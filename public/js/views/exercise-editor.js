/* DayTrace — 动作编辑 / 选择（计划页与今日页共用） */
import { esc, uid, num, MODE_UNIT } from '../util.js';
import { icon } from '../icons.js';
import { openModal, toast } from '../components.js';
import { store } from '../store.js';
import { audio } from '../audio.js';

const COLORS = ['#E4572E', '#F2A03D', '#2F6BFF', '#12A594', '#8FD14F', '#7C5CFF', '#D6427E', '#0F3D33'];
const TYPES = [
  { id: 'strength', label: '力量' },
  { id: 'cardio', label: '有氧' },
  { id: 'mobility', label: '恢复' },
];
const MODES = [
  { id: 'reps', label: '次数（次）' },
  { id: 'seconds', label: '计时（秒）' },
  { id: 'minutes', label: '时长（分钟）' },
  { id: 'max', label: '尽力（记录实际次数）' },
];

export function openExerciseEditor({ exercise = null, onSave, onDelete } = {}) {
  const isNew = !exercise;
  const ex = exercise || {
    id: uid('ex'),
    name: '',
    type: 'strength',
    mode: 'reps',
    unit: '次',
    sets: 3,
    min: 8,
    max: 12,
    rest: 75,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    note: '',
  };
  const body = `
    <div class="field">
      <label for="ex-name">动作名称</label>
      <input id="ex-name" type="text" value="${esc(ex.name)}" placeholder="例如：跪姿俯卧撑" maxlength="24" />
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
      <div class="field"><label for="ex-type">类型</label>
        <select id="ex-type">${TYPES.map((t) => `<option value="${t.id}" ${t.id === ex.type ? 'selected' : ''}>${t.label}</option>`).join('')}</select>
      </div>
      <div class="field"><label for="ex-mode">计量方式</label>
        <select id="ex-mode">${MODES.map((m) => `<option value="${m.id}" ${m.id === ex.mode ? 'selected' : ''}>${m.label}</option>`).join('')}</select>
      </div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:12px">
      <div class="field"><label for="ex-sets">默认组数</label><input id="ex-sets" type="number" min="1" max="12" value="${num(ex.sets, 3)}" /></div>
      <div class="field"><label for="ex-rest">组间休息（秒）</label><input id="ex-rest" type="number" min="0" max="600" step="5" value="${num(ex.rest, 60)}" /></div>
      <div class="field"><label for="ex-min">目标下限</label><input id="ex-min" type="number" min="0" max="999" value="${num(ex.min, 8)}" /></div>
      <div class="field"><label for="ex-max">目标上限</label><input id="ex-max" type="number" min="0" max="999" value="${num(ex.max, 12)}" /></div>
    </div>
    <div class="field">
      <span class="field-label">标识色</span>
      <div class="row wrap" id="ex-colors">
        ${COLORS.map(
          (c) =>
            `<button type="button" class="chip tiny color-chip ${c === ex.color ? 'on' : ''}" data-color="${c}" style="border-color:${c}">
              <i class="dot" style="background:${c}"></i>${c === ex.color ? '已选' : ''}
            </button>`,
        ).join('')}
      </div>
    </div>
    <div class="field">
      <label for="ex-note">动作要点（可选）</label>
      <textarea id="ex-note" maxlength="140" placeholder="例如：核心收紧，身体一条直线">${esc(ex.note || '')}</textarea>
    </div>`;

  let color = ex.color;
  const modal = openModal({
    title: isNew ? '新增运动' : `编辑「${ex.name}」`,
    subtitle: '动作库是之后新增计划项的默认值；已有计划项保留各自的设置',
    body,
    size: 'md',
    actions: [
      ...(onDelete
        ? [{ label: '删除动作', variant: 'ghost', icon: 'trash', onClick: ({ close }) => { close(); onDelete(ex); } }]
        : []),
      { label: '取消', variant: 'ghost', onClick: ({ close }) => close() },
      {
        label: isNew ? '添加动作' : '保存',
        variant: 'primary',
        icon: 'check',
        onClick: ({ close, root }) => {
          const name = root.querySelector('#ex-name').value.trim();
          if (!name) {
            toast('请先填写动作名称', { tone: 'danger' });
            root.querySelector('#ex-name').focus();
            audio.play('error');
            return;
          }
          const mode = root.querySelector('#ex-mode').value;
          const min = num(root.querySelector('#ex-min').value, 0);
          const max = Math.max(min, num(root.querySelector('#ex-max').value, min));
          const next = {
            ...ex,
            name,
            type: root.querySelector('#ex-type').value,
            mode,
            unit: mode === 'seconds' ? '秒' : mode === 'minutes' ? '分钟' : '次',
            sets: Math.max(1, Math.min(12, num(root.querySelector('#ex-sets').value, 3))),
            rest: Math.max(0, num(root.querySelector('#ex-rest').value, 60)),
            min: mode === 'max' ? 0 : min,
            max: mode === 'max' ? 0 : max,
            color,
            note: root.querySelector('#ex-note').value.trim(),
          };
          close();
          onSave?.(next, isNew);
        },
      },
    ],
    onMount: ({ root }) => {
      root.querySelectorAll('.color-chip').forEach((b) =>
        b.addEventListener('click', () => {
          color = b.dataset.color;
          root.querySelectorAll('.color-chip').forEach((o) => {
            o.classList.toggle('on', o === b);
            o.innerHTML = `<i class="dot" style="background:${o.dataset.color}"></i>${o === b ? '已选' : ''}`;
          });
        }),
      );
      root.querySelector('#ex-mode').addEventListener('change', (e) => {
        const isMax = e.target.value === 'max';
        root.querySelector('#ex-min').disabled = isMax;
        root.querySelector('#ex-max').disabled = isMax;
      });
    },
  });
  return modal;
}

export function openExercisePicker({ onPick, title = '添加动作', allowCreate = true } = {}) {
  const list = () => store.state.exercises || [];
  const render = (filter = '') => {
    const items = list().filter((e) => !filter || e.name.includes(filter));
    if (!items.length) return `<div class="empty-mini">没有匹配的动作，试试新建一个。</div>`;
    return items
      .map(
        (e) => `<button type="button" class="picker-item" data-pick="${esc(e.id)}">
            <b><span class="dot" style="background:${esc(e.color)};margin-right:6px"></span>${esc(e.name)}</b>
            <span>${e.sets} 组 · ${e.mode === 'max' ? '尽力' : `${e.min}–${e.max} ${esc(MODE_UNIT[e.mode] || e.unit || '')}`} · ${
          TYPES.find((t) => t.id === e.type)?.label || ''
        }</span>
          </button>`,
      )
      .join('');
  };
  const modal = openModal({
    title,
    subtitle: '从动作库选择，或新建一个专属动作',
    size: 'lg',
    body: `<div class="row" style="gap:8px">
        <input id="pick-search" type="text" placeholder="搜索动作…" style="flex:1" />
        ${allowCreate ? `<button class="btn accent sm" type="button" id="pick-new">${icon('plus', 16)}新建</button>` : ''}
      </div>
      <div class="picker-grid" id="pick-grid">${render()}</div>`,
    onMount: ({ root, close }) => {
      const grid = root.querySelector('#pick-grid');
      const bind = () => {
        grid.querySelectorAll('[data-pick]').forEach((b) =>
          b.addEventListener('click', () => {
            const ex = list().find((e) => e.id === b.dataset.pick);
            close();
            if (ex) onPick?.(ex);
          }),
        );
      };
      bind();
      root.querySelector('#pick-search').addEventListener('input', (e) => {
        grid.innerHTML = render(e.target.value.trim());
        bind();
      });
      root.querySelector('#pick-new')?.addEventListener('click', () => {
        close();
        openExerciseEditor({
          onSave: (ex) => {
            store.mutate((s) => s.exercises.push(ex));
            toast(`已添加「${ex.name}」`, { tone: 'success' });
            onPick?.(ex);
          },
        });
      });
    },
  });
  return modal;
}
