/* DayTrace — 设置抽屉：账户、偏好、数据与部署信息 */
import { store, logoutLocal } from '../store.js';
import { api } from '../api.js';
import { icon } from '../icons.js';
import { audio } from '../audio.js';
import { confirmDialog, openDrawer, toast } from '../components.js';
import { clone, download, esc, fmtMinutes, num } from '../util.js';
import { buildDemoLogs } from '../demo.js';
import { summarize, resolveDay } from '../stats.js';
import { dateKey } from '../util.js';

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  try {
    localStorage.setItem('daytrace.theme', theme === 'dark' ? 'dark' : 'light');
  } catch {
    /* ignore */
  }
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a1310' : '#0f3d33');
}

export function openSettings({ onLock } = {}) {
  const s = store.state;
  const st = s.settings;
  const totalDays = Object.keys(s.logs || {}).length;
  const todayStats = summarize(resolveDay(s, dateKey()));

  const body = `
    <div class="setting-group">
      <h4>${icon('shield', 15)}账户与安全</h4>
      <div class="setting-row">
        <div class="sr-text"><b>访问密码</b><span>会话有效期 30 天，改动立即生效</span></div>
        <button class="btn ghost sm" data-s="pw-open">${icon('key', 15)}修改</button>
      </div>
      <div id="pw-form" class="hide" style="display:grid;gap:8px">
        <input type="password" id="pw-current" placeholder="当前密码" autocomplete="current-password" />
        <input type="password" id="pw-next" placeholder="新密码（至少 6 位）" autocomplete="new-password" />
        <input type="password" id="pw-confirm" placeholder="确认新密码" autocomplete="new-password" />
        <div class="row"><button class="btn primary sm" data-s="pw-save">${icon('check', 15)}保存新密码</button>
        <button class="btn ghost sm" data-s="pw-cancel">取消</button></div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><b>退出登录</b><span>清除本机令牌与缓存</span></div>
        <button class="btn ghost sm" data-s="logout">${icon('logout', 15)}退出</button>
      </div>
    </div>

    <div class="setting-group">
      <h4>${icon('settings', 15)}偏好</h4>
      <div class="setting-row">
        <div class="sr-text"><b>外观</b><span>浅色纸张 / 深色松林</span></div>
        <div class="row" style="gap:4px">
          <button class="chip tiny ${st.theme !== 'dark' ? 'on' : ''}" data-s="theme-light">${icon('sun', 13)}浅色</button>
          <button class="chip tiny ${st.theme === 'dark' ? 'on' : ''}" data-s="theme-dark">${icon('moon', 13)}深色</button>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><b>声音反馈</b><span>打卡、计时提示音</span></div>
        <label class="switch"><input type="checkbox" data-s="sound" ${st.sound ? 'checked' : ''} /><span class="track"></span></label>
      </div>
      <div class="setting-row">
        <div class="sr-text"><b>默认组间休息</b><span>今日页计时器初始值</span></div>
        <div class="stepper">
          <button type="button" data-s="rest-minus">${icon('minus', 14)}</button>
          <input type="number" value="${num(st.restDefault, 75)}" min="15" max="300" step="5" data-s="rest-input" style="width:52px" />
          <button type="button" data-s="rest-plus">${icon('plus', 14)}</button>
          <span class="unit">秒</span>
        </div>
      </div>
      <div class="setting-row">
        <div class="sr-text"><b>每日目标时长</b><span>图表中的目标虚线</span></div>
        <div class="stepper">
          <button type="button" data-s="goal-minus">${icon('minus', 14)}</button>
          <input type="number" value="${num(st.goalMinutes, 45)}" min="10" max="240" step="5" data-s="goal-input" style="width:52px" />
          <button type="button" data-s="goal-plus">${icon('plus', 14)}</button>
          <span class="unit">分钟</span>
        </div>
      </div>
    </div>

    <div class="setting-group">
      <h4>${icon('cloud', 15)}数据</h4>
      <div class="setting-row">
        <div class="sr-text"><b>${totalDays} 天记录</b><span>今天已完成 ${Math.round(todayStats.ratio * 100)}% · ${fmtMinutes(todayStats.totalMinutes)}</span></div>
        <span class="badge" style="background:rgba(18,165,148,.14);color:var(--teal)">自动同步</span>
      </div>
      <div class="row wrap">
        <button class="btn ghost sm" data-s="export">${icon('download', 15)}导出备份</button>
        <button class="btn ghost sm" data-s="import">${icon('upload', 15)}导入备份</button>
        <button class="btn ghost sm" data-s="demo">${icon('sparkles', 15)}载入示例数据</button>
        <button class="btn ghost sm" data-s="clear" style="color:var(--danger)">${icon('trash', 15)}清空所有记录</button>
      </div>
      <input type="file" id="import-file" accept="application/json,.json" class="hide" />
      <p class="muted" style="font-size:11.5px">备份为 JSON，包含计划、动作库与全部打卡；导入会覆盖当前数据（可撤销）。</p>
    </div>

    <div class="setting-group">
      <h4>${icon('bolt', 15)}键盘快捷键</h4>
      <div class="row wrap" style="font-size:12px" >
        ${[
          ['1 / 2 / 3 / 4', '切换视图'],
          ['T', '回到今天'],
          ['← / →', '前一天 / 后一天'],
          ['空格', '计时器开始 / 暂停'],
          ['M', '静音'],
          ['D', '切换主题'],
        ]
          .map(([k, v]) => `<span class="chip tiny"><b>${esc(k)}</b> ${esc(v)}</span>`)
          .join('')}
      </div>
    </div>

    <div class="setting-group">
      <h4>${icon('info', 15)}部署</h4>
      <p class="muted" style="font-size:12px;line-height:1.8">
        本站为 Cloudflare Pages + Functions + KV 架构：<br />
        · 环境变量 <code>DAYTRACE_PASSWORD</code> 为初始访问密码<br />
        · KV 绑定名 <code>DAYTRACE_KV</code> 存放计划与打卡<br />
        · 可选 <code>SESSION_SECRET</code> 用于会话签名<br />
        修改密码后，新密码以 PBKDF2 哈希保存在 KV 中。
      </p>
    </div>`;

  const drawer = openDrawer({
    title: '设置',
    subtitle: 'DayTrace v1.0 · 数据只属于你',
    body,
    onMount: ({ root, close }) => {
      const rerender = () => {
        close();
        openSettings({ onLock });
      };

      root.addEventListener('click', async (e) => {
        const btn = e.target.closest('[data-s]');
        if (!btn) return;
        const action = btn.dataset.s;
        audio.unlock();
        switch (action) {
          case 'pw-open':
            root.querySelector('#pw-form').classList.remove('hide');
            root.querySelector('#pw-current').focus();
            break;
          case 'pw-cancel':
            root.querySelector('#pw-form').classList.add('hide');
            break;
          case 'pw-save': {
            const cur = root.querySelector('#pw-current').value;
            const next = root.querySelector('#pw-next').value;
            const confirm = root.querySelector('#pw-confirm').value;
            if (next.length < 6) return toast('新密码至少 6 位', { tone: 'danger' });
            if (next !== confirm) return toast('两次输入的新密码不一致', { tone: 'danger' });
            btn.disabled = true;
            try {
              const res = await api.changePassword(cur, next);
              const { auth } = await import('../api.js');
              auth.token = res.token;
              toast('密码已更新', { tone: 'success' });
              root.querySelector('#pw-form').classList.add('hide');
              root.querySelectorAll('#pw-form input').forEach((i) => (i.value = ''));
            } catch (err) {
              toast(err.message || '修改失败', { tone: 'danger' });
              audio.play('error');
            }
            btn.disabled = false;
            break;
          }
          case 'logout': {
            const ok = await confirmDialog({
              title: '退出登录？',
              message: '本机保存的令牌与离线缓存会被清除，云端数据不受影响。',
              confirmText: '退出',
            });
            if (!ok) break;
            try {
              await api.logout();
            } catch {
              /* ignore */
            }
            logoutLocal();
            close();
            onLock?.();
            break;
          }
          case 'theme-light':
          case 'theme-dark': {
            const theme = action === 'theme-dark' ? 'dark' : 'light';
            store.mutate((s2) => (s2.settings.theme = theme), { silent: true });
            applyTheme(theme);
            root.querySelectorAll('[data-s^="theme-"]').forEach((b) => b.classList.toggle('on', b.dataset.s === action));
            break;
          }
          case 'rest-minus':
          case 'rest-plus': {
            const input = root.querySelector('[data-s="rest-input"]');
            const v = Math.max(15, Math.min(300, num(input.value) + (action === 'rest-plus' ? 5 : -5)));
            input.value = v;
            store.mutate((s2) => (s2.settings.restDefault = v), { silent: true });
            break;
          }
          case 'goal-minus':
          case 'goal-plus': {
            const input = root.querySelector('[data-s="goal-input"]');
            const v = Math.max(10, Math.min(240, num(input.value) + (action === 'goal-plus' ? 5 : -5)));
            input.value = v;
            store.mutate((s2) => (s2.settings.goalMinutes = v), { silent: true });
            break;
          }
          case 'export': {
            const payload = { app: 'DayTrace', version: 1, exportedAt: new Date().toISOString(), data: store.state };
            download(`daytrace-backup-${dateKey()}.json`, JSON.stringify(payload, null, 2));
            toast('备份已导出', { tone: 'success' });
            break;
          }
          case 'import':
            root.querySelector('#import-file').click();
            break;
          case 'demo': {
            const ok = await confirmDialog({
              title: '载入示例数据？',
              message: '会生成最近 12 周的示例打卡记录（覆盖现有记录），方便预览月历与统计。此操作可撤销。',
              confirmText: '载入',
            });
            if (!ok) break;
            store.checkpoint('载入示例数据');
            store.mutate((s2) => {
              s2.logs = buildDemoLogs(s2, 84);
            });
            toast('示例数据已载入', { tone: 'success', action: '撤销', onAction: () => store.undo() });
            rerender();
            break;
          }
          case 'clear': {
            const ok = await confirmDialog({
              title: '清空所有打卡记录？',
              message: '计划与动作库会保留，所有历史打卡将被删除。此操作可撤销。',
              confirmText: '清空',
              danger: true,
            });
            if (!ok) break;
            store.checkpoint('清空所有记录');
            store.mutate((s2) => {
              s2.logs = {};
            });
            toast('已清空所有记录', { action: '撤销', onAction: () => store.undo() });
            rerender();
            break;
          }
          default:
            break;
        }
      });

      root.addEventListener('change', (e) => {
        const el = e.target.closest('[data-s]');
        if (!el) return;
        if (el.dataset.s === 'sound') {
          const on = el.checked;
          store.mutate((s2) => (s2.settings.sound = on), { silent: true });
          audio.setEnabled(on);
          if (on) audio.play('check');
          document.dispatchEvent(new CustomEvent('daytrace:sound', { detail: on }));
        } else if (el.dataset.s === 'rest-input') {
          store.mutate((s2) => (s2.settings.restDefault = Math.max(15, Math.min(300, num(el.value)))), { silent: true });
        } else if (el.dataset.s === 'goal-input') {
          store.mutate((s2) => (s2.settings.goalMinutes = Math.max(10, Math.min(240, num(el.value)))), { silent: true });
        }
      });

      root.querySelector('#import-file').addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const text = await file.text();
          const parsed = JSON.parse(text);
          const data = parsed.data || parsed;
          if (!data.plan || !data.exercises || !data.logs) throw new Error('文件结构不正确');
          const ok = await confirmDialog({
            title: '导入备份？',
            message: `将覆盖当前计划与 ${Object.keys(data.logs).length} 天记录。此操作可撤销。`,
            confirmText: '导入',
          });
          if (!ok) return;
          store.checkpoint('导入备份');
          store.mutate((s2) => {
            const keep = clone(s2.settings);
            Object.assign(s2, data);
            s2.settings = { ...keep, ...(data.settings || {}) };
          });
          applyTheme(store.state.settings.theme);
          audio.setEnabled(store.state.settings.sound);
          toast('备份已导入', { tone: 'success', action: '撤销', onAction: () => store.undo() });
          rerender();
        } catch (err) {
          toast(`导入失败：${err.message}`, { tone: 'danger' });
        } finally {
          e.target.value = '';
        }
      });
    },
  });
  return drawer;
}
