/* DayTrace — 计划定制：周计划、动作库 */
import { store } from '../store.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';
import { confirmDialog, toast } from '../components.js';
import { clamp, esc, KIND_META, num, uid, WEEKDAYS, weekdayIndex, targetLabel } from '../util.js';
import { exMap } from '../stats.js';
import { seniorCard } from '../suggestions.js';
import { openExerciseEditor, openExercisePicker } from './exercise-editor.js';

const KINDS = [
  { id: 'strength', label: '力量' },
  { id: 'cardio', label: '有氧' },
  { id: 'mobility', label: '恢复 / 拉伸' },
  { id: 'rest', label: '完全休息' },
];
const MODES = [
  { id: 'reps', label: '次数' },
  { id: 'seconds', label: '秒' },
  { id: 'minutes', label: '分钟' },
  { id: 'max', label: '尽力' },
];

export function render(root) {
  const s = store.state;
  const idx = clamp(store.ui.planDay, 0, 6);
  const day = s.plan.week[idx];
  const map = exMap(s);

  root.innerHTML = `<div class="view">
    <div class="spread" style="margin-bottom:16px;flex-wrap:wrap">
      <div>
        <p class="eyebrow">Weekly blueprint</p>
        <h2 style="font-size:22px">周计划</h2>
        <p class="muted" style="font-size:13px">改动立即生效，并同步到云端。历史打卡不受影响。</p>
      </div>
      <div class="row wrap">
        <button class="btn ghost sm" data-action="reset-week">${icon('reset', 16)}恢复初始草案</button>
        <button class="btn primary sm" data-action="goto-today">${icon('today', 16)}回到打卡</button>
      </div>
    </div>

    <div class="week-strip" style="margin-bottom:18px">
      ${s.plan.week
        .map((d, i) => {
          const k = KIND_META[d.kind] || KIND_META.rest;
          const names = (d.items || []).map((it) => map[it.exId]?.name || '未知动作');
          return `<button class="day-card ${i === idx ? 'selected' : ''} ${i === weekdayIndex(new Date()) ? 'is-today' : ''}" data-action="select-day" data-day="${i}">
            <div class="dc-top"><span class="dc-wd">${WEEKDAYS[i]}</span><span class="dc-kind" style="background:${k.color}"></span></div>
            <div class="dc-title">${esc(d.title || k.label)}</div>
            <div class="dc-list">${names.length ? names.slice(0, 3).map(esc).join('<br>') : '休息'}</div>
          </button>`;
        })
        .join('')}
    </div>

    <div class="grid-2">
      <div class="stack">
        <section class="card" style="--i:1">
          <div class="card-head">
            <div>
              <h3 class="card-title">${icon('plan', 18)}${WEEKDAYS[idx]} · 训练安排</h3>
              <p class="card-sub">拖动左侧手柄可调整顺序，手机端用 ↑ ↓ 按钮</p>
            </div>
            <button class="btn accent sm" data-action="add-item">${icon('plus', 16)}添加动作</button>
          </div>

          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px">
            <div class="field"><label for="day-kind">类型</label>
              <select id="day-kind" data-action="day-kind" data-fkey="kind">
                ${KINDS.map((k) => `<option value="${k.id}" ${k.id === day.kind ? 'selected' : ''}>${k.label}</option>`).join('')}
              </select>
            </div>
            <div class="field"><label for="day-title">标题</label>
              <input id="day-title" type="text" maxlength="20" value="${esc(day.title || '')}" data-action="day-title" data-fkey="title" placeholder="例如：力量 · 护膝" />
            </div>
          </div>
          <div class="field" style="margin-bottom:16px">
            <label for="day-note">说明</label>
            <textarea id="day-note" maxlength="160" data-action="day-note" data-fkey="note" placeholder="例如：力量为主，量力而行，注意呼吸">${esc(day.note || '')}</textarea>
          </div>

          <div id="plan-items">
            ${
              (day.items || []).length
                ? day.items.map((it, i) => planItem(it, i, day.items.length, map)).join('')
                : `<div class="empty-mini">这一天没有安排动作${day.kind === 'rest' ? '（完全休息）' : ''}，点右上角「添加动作」开始。</div>`
            }
          </div>
        </section>

      </div>

      <div class="side-sticky">
        ${seniorCard()}
        ${libraryCard(s)}
        <section class="card" style="--i:3">
          <div class="card-head"><div><h3 class="card-title">${icon('info', 18)}小提示</h3></div></div>
          <ul class="muted" style="font-size:12.5px;line-height:1.9;padding-left:18px;margin:0">
            <li>「尽力」模式不设定目标，打卡时记录实际完成次数。</li>
            <li>膝盖不舒服时，把椅子深蹲换成靠墙静蹲更稳妥。</li>

            <li>删除动作只影响之后的计划，历史记录仍然保留。</li>
          </ul>
        </section>
      </div>
    </div>
  </div>`;

  bind(root);
}

function planItem(it, i, total, map) {
  const ex = map[it.exId];
  const mode = it.mode || ex?.mode || 'reps';
  const unit = mode === 'seconds' ? '秒' : mode === 'minutes' ? '分钟' : '次';
  return `<div class="plan-item" draggable="true" data-index="${i}" data-id="${esc(it.id)}">
    <span class="drag-handle" title="拖动排序">${icon('drag', 18)}</span>
    <div>
      <div class="pi-name"><span class="dot" style="background:${esc(ex?.color || '#6B7F79')}"></span>${esc(ex?.name || '已删除的动作')}
        <span class="badge" style="background:${KIND_META[ex?.type || 'strength']?.tint};color:${KIND_META[ex?.type || 'strength']?.color}">${
    KIND_META[ex?.type || 'strength']?.label
  }</span>
      </div>
      <div class="pi-controls">
        <span class="mini-field">组数
          <input type="number" min="1" max="12" value="${num(it.sets, 1)}" data-action="item-field" data-field="sets" data-id="${esc(it.id)}" data-fkey="sets-${esc(it.id)}" />
        </span>
        <span class="mini-field">方式
          <select data-action="item-mode" data-id="${esc(it.id)}" data-fkey="mode-${esc(it.id)}">
            ${MODES.map((m) => `<option value="${m.id}" ${m.id === mode ? 'selected' : ''}>${m.label}</option>`).join('')}
          </select>
        </span>
        <span class="mini-field">目标
          <input type="number" min="0" max="999" value="${num(it.min)}" data-action="item-field" data-field="min" data-id="${esc(it.id)}" data-fkey="min-${esc(it.id)}" ${mode === 'max' ? 'disabled' : ''} />
          <span>–</span>
          <input type="number" min="0" max="999" value="${num(it.max)}" data-action="item-field" data-field="max" data-id="${esc(it.id)}" data-fkey="max-${esc(it.id)}" ${mode === 'max' ? 'disabled' : ''} />
          <span>${mode === 'max' ? '尽力' : unit}</span>
        </span>

      </div>
    </div>
    <div class="row" style="gap:3px">
      <button class="icon-btn sm" data-action="item-up" data-id="${esc(it.id)}" ${i === 0 ? 'disabled' : ''} aria-label="上移">${icon('arrowUp', 15)}</button>
      <button class="icon-btn sm" data-action="item-down" data-id="${esc(it.id)}" ${i === total - 1 ? 'disabled' : ''} aria-label="下移">${icon('arrowDown', 15)}</button>
      <button class="icon-btn sm" data-action="item-edit-ex" data-id="${esc(it.id)}" aria-label="编辑动作">${icon('edit', 15)}</button>
      <button class="icon-btn sm danger" data-action="item-remove" data-id="${esc(it.id)}" aria-label="移除">${icon('trash', 15)}</button>
    </div>
  </div>`;
}


function libraryCard(s) {
  return `<section class="card" style="--i:2">
    <div class="card-head">
      <div><h3 class="card-title">${icon('dumbbell', 18)}动作库</h3>
      <p class="card-sub">${s.exercises.length} 个动作 · 点击查看要点</p></div>
      <button class="btn accent sm" data-action="ex-new">${icon('plus', 16)}新增</button>
    </div>
    <div class="ex-lib">
      ${s.exercises
        .map(
          (ex) => `<div class="ex-card" data-ex="${esc(ex.id)}">
          <div class="ec-actions">
            <button class="icon-btn sm" data-action="ex-edit" data-ex="${esc(ex.id)}" aria-label="编辑">${icon('edit', 14)}</button>
            <button class="icon-btn sm danger" data-action="ex-delete" data-ex="${esc(ex.id)}" aria-label="删除">${icon('trash', 14)}</button>
          </div>
          <div class="ec-head"><span class="dot" style="background:${esc(ex.color)}"></span><span class="ec-name">${esc(ex.name)}</span></div>
          <div class="ec-meta">${esc(targetLabel({ sets: ex.sets, min: ex.min, max: ex.max, mode: ex.mode }, ex))} · ${
            KIND_META[ex.type]?.label || ''
          }</div>
          ${ex.note ? `<div class="ec-note">${esc(ex.note)}</div>` : ''}
        </div>`,
        )
        .join('')}
    </div>
  </section>`;
}

/* ---------------- 交互 ---------------- */

function bind(root) {
  if (root.__boundPlan) return;
  root.__boundPlan = true;

  const dayIdx = () => clamp(store.ui.planDay, 0, 6);
  const day = () => store.state.plan.week[dayIdx()];
  const findItem = (id) => day().items.find((x) => x.id === id);

  const refreshStrip = () => {
    const map = exMap(store.state);
    root.querySelectorAll('.day-card').forEach((card) => {
      const i = num(card.dataset.day);
      const d = store.state.plan.week[i];
      const names = (d.items || []).map((it) => map[it.exId]?.name || '未知动作');
      card.querySelector('.dc-title').textContent = d.title || KIND_META[d.kind]?.label || '';
      card.querySelector('.dc-list').innerHTML = names.length
        ? names.slice(0, 3).map(esc).join('<br>')
        : '休息';
      card.querySelector('.dc-kind').style.background = KIND_META[d.kind]?.color || 'var(--muted)';
    });
  };

  root.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    audio.unlock();

    switch (action) {
      case 'select-day':
        store.ui.planDay = num(btn.dataset.day);
        render(root);
        break;
      case 'goto-today':
        location.hash = '#/today';
        break;
      case 'add-item':
        openExercisePicker({
          title: `为${WEEKDAYS[dayIdx()]}添加动作`,
          onPick: (ex) => {
            store.mutate((s) => {
              s.plan.week[dayIdx()].items.push({
                id: uid('it'),
                exId: ex.id,
                sets: num(ex.sets, 3),
                min: num(ex.min),
                max: num(ex.max),
                mode: ex.mode,

              });
              if (s.plan.week[dayIdx()].kind === 'rest') s.plan.week[dayIdx()].kind = ex.type === 'cardio' ? 'cardio' : 'strength';
            });
            audio.play('check');
            toast(`已添加「${ex.name}」`, { tone: 'success', duration: 2400 });
          },
        });
        break;
      case 'item-remove': {
        const it = findItem(btn.dataset.id);
        const name = exMap(store.state)[it?.exId]?.name || '动作';
        store.checkpoint(`移除「${name}」`);
        store.mutate((s) => {
          s.plan.week[dayIdx()].items = s.plan.week[dayIdx()].items.filter((x) => x.id !== btn.dataset.id);
        });
        toast(`已从${WEEKDAYS[dayIdx()]}移除「${name}」`, {
          action: '撤销',
          onAction: () => store.undo(),
        });
        break;
      }
      case 'item-up':
      case 'item-down': {
        const items = day().items;
        const i = items.findIndex((x) => x.id === btn.dataset.id);
        const j = action === 'item-up' ? i - 1 : i + 1;
        if (i < 0 || j < 0 || j >= items.length) break;
        store.mutate((s) => {
          const arr = s.plan.week[dayIdx()].items;
          const [x] = arr.splice(i, 1);
          arr.splice(j, 0, x);
        });
        audio.play('tick');
        break;
      }
      case 'item-edit-ex': {
        const it = findItem(btn.dataset.id);
        const ex = store.state.exercises.find((x) => x.id === it?.exId);
        if (!ex) break;
        editExercise(ex);
        break;
      }
      case 'ex-new':
        openExerciseEditor({
          onSave: (ex) => {
            store.mutate((s) => s.exercises.push(ex));
            toast(`已新增「${ex.name}」`, { tone: 'success' });
            audio.play('check');
          },
        });
        break;
      case 'ex-edit': {
        const ex = store.state.exercises.find((x) => x.id === btn.dataset.ex);
        if (ex) editExercise(ex);
        break;
      }
      case 'ex-delete': {
        const ex = store.state.exercises.find((x) => x.id === btn.dataset.ex);
        if (!ex) break;
        const used = store.state.plan.week.reduce(
          (a, d) => a + d.items.filter((i) => i.exId === ex.id).length,
          0,
        );
        const ok = await confirmDialog({
          title: `删除「${ex.name}」？`,
          message: used
            ? `它出现在 ${used} 个计划项中，删除后这些计划项也会移除。历史打卡记录会保留。`
            : '该动作未被任何计划使用，历史记录会保留。',
          confirmText: '删除',
          danger: true,
        });
        if (!ok) break;
        store.checkpoint(`删除动作「${ex.name}」`);
        store.mutate((s) => {
          s.exercises = s.exercises.filter((x) => x.id !== ex.id);
          s.plan.week.forEach((d) => {
            d.items = d.items.filter((i) => i.exId !== ex.id);
          });
        });
        toast(`已删除「${ex.name}」`, { action: '撤销', onAction: () => store.undo() });
        break;
      }

      case 'reset-week': {
        const ok = await confirmDialog({
          title: '恢复初始训练草案？',
          message: '周计划与动作库会回到最初的草案（周一力量、周二快走…），所有历史打卡记录保持不变。',
          confirmText: '恢复',
        });
        if (!ok) break;
        try {
          const tpl = await api.template();
          store.checkpoint('恢复初始草案');
          store.mutate((s) => {
            s.plan.week = tpl.week;
            const ids = new Set(s.exercises.map((x) => x.id));
            tpl.exercises.forEach((ex) => {
              if (!ids.has(ex.id)) s.exercises.push(ex);
            });
          });
          toast('已恢复初始草案', { tone: 'success', action: '撤销', onAction: () => store.undo() });
        } catch (err) {
          toast(err.message || '恢复失败', { tone: 'danger' });
        }
        break;
      }
      default:
        break;
    }
  });

  root.addEventListener('input', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'day-title') {
      store.mutate((s) => (s.plan.week[dayIdx()].title = el.value), { silent: true });
      refreshStrip();
    } else if (action === 'day-note') {
      store.mutate((s) => (s.plan.week[dayIdx()].note = el.value), { silent: true });
    } else if (action === 'item-field') {
      const field = el.dataset.field;
      const v = clamp(num(el.value), field === 'sets' ? 1 : 0, field === 'sets' ? 12 : field === 'rest' ? 600 : 999);
      store.mutate(
        (s) => {
          const it = s.plan.week[dayIdx()].items.find((x) => x.id === el.dataset.id);
          if (it) it[field] = v;
        },
        { silent: true },
      );

    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'day-kind') {
      store.mutate((s) => (s.plan.week[dayIdx()].kind = el.value));
      refreshStrip();
    } else if (action === 'item-mode') {
      store.mutate((s) => {
        const it = s.plan.week[dayIdx()].items.find((x) => x.id === el.dataset.id);
        if (!it) return;
        it.mode = el.value;
        const ex = s.exercises.find((x) => x.id === it.exId);
        if (el.value === 'max') {
          it.min = 0;
          it.max = 0;
        } else if (ex && (!it.min || !it.max)) {
          it.min = num(ex.min);
          it.max = num(ex.max);
        }
      });
    }
  });

  /* 拖拽排序 */
  let dragId = null;
  root.addEventListener('dragstart', (e) => {
    const item = e.target.closest('.plan-item');
    if (!item) return;
    dragId = item.dataset.id;
    item.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    try {
      e.dataTransfer.setData('text/plain', dragId);
    } catch {
      /* ignore */
    }
  });
  root.addEventListener('dragend', (e) => {
    e.target.closest('.plan-item')?.classList.remove('dragging');
    root.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over'));
    dragId = null;
  });
  root.addEventListener('dragover', (e) => {
    const item = e.target.closest('.plan-item');
    if (!item || !dragId) return;
    e.preventDefault();
    root.querySelectorAll('.drag-over').forEach((x) => x.classList.remove('drag-over'));
    if (item.dataset.id !== dragId) item.classList.add('drag-over');
  });
  root.addEventListener('drop', (e) => {
    const item = e.target.closest('.plan-item');
    if (!item || !dragId) return;
    e.preventDefault();
    const from = day().items.findIndex((x) => x.id === dragId);
    const to = day().items.findIndex((x) => x.id === item.dataset.id);
    if (from < 0 || to < 0 || from === to) return;
    store.mutate((s) => {
      const arr = s.plan.week[dayIdx()].items;
      const [x] = arr.splice(from, 1);
      arr.splice(to, 0, x);
    });
    audio.play('tick');
  });
}

function editExercise(ex) {
  openExerciseEditor({
    exercise: ex,
    onSave: (next) => {
      store.checkpoint(`编辑「${ex.name}」`);
      store.mutate((s) => {
        const i = s.exercises.findIndex((x) => x.id === next.id);
        if (i >= 0) s.exercises[i] = next;
      });
      toast(`已保存「${next.name}」`, { tone: 'success', action: '撤销', onAction: () => store.undo() });
    },
    onDelete: async (target) => {
      const ok = await confirmDialog({
        title: `删除「${target.name}」？`,
        message: '删除后，使用该动作的计划项也会移除；历史打卡记录保留。',
        confirmText: '删除',
        danger: true,
      });
      if (!ok) return;
      store.checkpoint(`删除动作「${target.name}」`);
      store.mutate((s) => {
        s.exercises = s.exercises.filter((x) => x.id !== target.id);
        s.plan.week.forEach((d) => (d.items = d.items.filter((i) => i.exId !== target.id)));
      });
      toast(`已删除「${target.name}」`, { action: '撤销', onAction: () => store.undo() });
    },
  });
}
