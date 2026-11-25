/* DayTrace — 中老年运动建议（面向 50 岁左右人群）
 * 内容依据世界卫生组织《关于身体活动和久坐行为的指南》与国内权威科普整理，
 * 仅作一般性健康引导，不能替代医生的个体化评估与处方。 */
import { icon } from './icons.js';
import { openModal } from './components.js';

const DEMOS = [
  {
    pose: 'squat',
    name: '椅子深蹲（扶椅背）',
    points: '臀部向后坐向椅子，膝盖对着脚尖方向；起身时呼气，全程扶稳椅背更安全。',
  },
  {
    pose: 'wallsit',
    name: '靠墙静蹲',
    points: '背贴墙下滑，大腿接近水平即可；膝盖不超过脚尖，膝不适就抬高角度或缩短时间。',
  },
  {
    pose: 'balance',
    name: '单腿站立（扶墙）',
    points: '一手轻扶墙，单腿站 10–20 秒后换边；这是预防跌倒最实用的平衡练习。',
  },
  {
    pose: 'walk',
    name: '快走',
    points: '抬头挺胸、自然摆臂，走到“能说话但不能唱歌”的强度，每次 20–30 分钟。',
  },
  {
    pose: 'stretch',
    name: '小腿后侧拉伸',
    points: '双手扶墙，后腿伸直、脚跟踩地，保持 20–30 秒后换边，运动后做更舒服。',
  },
];

/* 简易动作示意图（内联 SVG，离线可用、随主题变色） */
function poseSVG(kind) {
  const g = 'stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"';
  const head = (cx, cy) => `<circle cx="${cx}" cy="${cy}" r="8" ${g}/>`;
  switch (kind) {
    case 'squat':
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${g}>
        ${head(44, 28)}
        <path d="M44 36 L44 60 L34 74 L40 94"/>
        <path d="M44 60 L58 74 L56 94"/>
        <path d="M44 44 L64 48"/>
        <path d="M84 56 L84 94 M62 72 L88 72 M66 94 L86 94"/>
      </g></svg>`;
    case 'wallsit':
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${g}>
        <path d="M30 18 L30 102"/>
        ${head(48, 32)}
        <path d="M46 40 L46 64 L70 64 L70 94"/>
        <path d="M46 48 L38 58"/>
      </g></svg>`;
    case 'balance':
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${g}>
        ${head(60, 26)}
        <path d="M60 34 L60 66"/>
        <path d="M60 66 L60 96"/>
        <path d="M60 66 L76 74 L70 86"/>
        <path d="M60 44 L38 38 M60 44 L82 38"/>
      </g></svg>`;
    case 'walk':
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${g}>
        ${head(56, 24)}
        <path d="M56 32 L56 62"/>
        <path d="M56 62 L44 94 M56 62 L68 88"/>
        <path d="M56 42 L40 52 M56 42 L70 50"/>
      </g></svg>`;
    case 'stretch':
      return `<svg viewBox="0 0 120 120" aria-hidden="true"><g ${g}>
        <path d="M30 22 L30 98"/>
        ${head(60, 30)}
        <path d="M56 38 L48 64 L62 92"/>
        <path d="M48 64 L34 94"/>
        <path d="M56 44 L34 46"/>
      </g></svg>`;
    default:
      return '';
  }
}

const DEMO_HTML = DEMOS.map(
  (d) => `<div class="demo-card">
      <div class="demo-fig">${poseSVG(d.pose)}</div>
      <div class="demo-name">${d.name}</div>
      <div class="demo-points">${d.points}</div>
    </div>`,
).join('');

export function seniorCard() {
  return `<section class="card senior-card" data-senior-card>
    <div class="card-head">
      <div>
        <h3 class="card-title">${icon('heart', 18)}中老年运动建议</h3>
        <p class="card-sub">面向 50 岁左右 · 参考 WHO 与国内权威指南</p>
      </div>
      <span class="badge" style="background:rgba(18,165,148,.14);color:var(--teal)">适量 · 安全 · 坚持</span>
    </div>
    <div class="senior-quick">
      <div class="sq-item"><b>150–300</b><span>每周中等强度有氧（分钟）</span></div>
      <div class="sq-item"><b>≥2 天</b><span>每周力量训练</span></div>
      <div class="sq-item"><b>≥3 天</b><span>每周平衡练习防跌倒</span></div>
    </div>
    <p class="senior-lead">「能说话、不能唱歌」就是合适的中等强度。从每天 10 分钟开始，循序渐进，安全第一。</p>
    <div class="senior-actions">
      <button class="btn accent sm" type="button" data-senior-open>${icon('book', 16)}查看动作示范与安全提示</button>
    </div>
  </section>`;
}

export function openSuggestions() {
  const body = `
    <div class="senior-section">
      <div class="senior-h">${icon('info', 16)}适用场景</div>
      <p class="senior-lead">适合 50 岁左右、以日常保健与慢病预防为目标的中老年朋友：久坐办公或退休在家、希望改善体力、控制体重、增强下肢力量与平衡。以下为一般性建议，慢性病或术后人群请先咨询医生。</p>
    </div>

    <div class="senior-section">
      <div class="senior-h">${icon('target', 16)}建议怎么练（每周目标）</div>
      <ul class="senior-ul">
        <li><b>有氧：</b>每周累计 150–300 分钟中等强度（快走、健步走、健身操、骑车、游泳），或 75–150 分钟高强度；可分多次完成，每次尽量 ≥10 分钟。</li>
        <li><b>力量：</b>每周 ≥2 天做主要肌群的中等强度力量练习（椅子深蹲、靠墙静蹲、臀桥、弹力带划船），每组 8–15 次、2–3 组。</li>
        <li><b>平衡与柔韧：</b>每周 ≥3 天做平衡训练（单腿站立、脚跟脚尖走）预防跌倒；每次运动后拉伸 5–10 分钟。</li>
        <li><b>少坐多动：</b>每坐 30–60 分钟起身活动 2–3 分钟，久坐对健康同样不利。</li>
      </ul>
    </div>

    <div class="senior-section">
      <div class="senior-h">${icon('wave', 16)}强度怎么把握</div>
      <div class="senior-tip">${icon('check', 14)} <b>谈话测试：</b>运动时能正常说话、但唱不了歌，通常是合适的中等强度；若说话费力、气喘明显，说明强度偏大，应放慢。<br/>${icon('check', 14)} <b>主观感觉：</b>“有点吃力但不难受”（自觉用力程度 11–13 级）为宜；服用降压药、β 受体阻滞剂者以主观感觉为准，不必强求目标心率。</div>
    </div>

    <div class="senior-section">
      <div class="senior-h">${icon('shield', 16)}注意事项与安全提示</div>
      <ul class="senior-ul">
        <li>循序渐进：从每次 10 分钟起步，每周加量不超过约 10%，给身体适应时间。</li>
        <li>运动前热身 5 分钟（慢走、活动关节），运动后拉伸放松。</li>
        <li>用力时呼气、不要憋气，避免血压骤升；动作放慢、控制好重心。</li>
        <li>穿防滑鞋、清开地面障碍，必要时扶墙或扶椅；浴室、楼梯等湿滑处尤其小心。</li>
        <li>避免空腹或饱餐后立即剧烈运动；餐后散步建议餐后 30 分钟左右再开始。</li>
        <li>高温、高湿、雾霾或身体不适时减少户外运动，注意补水。</li>
      </ul>
      <div class="senior-tip senior-warn">${icon('info', 14)} <b>出现以下情况请立即停止并就医：</b>胸痛或胸闷、明显气短、头晕或眼前发黑、心慌、关节剧烈疼痛、单侧无力或说话不清。有高血压、冠心病、糖尿病、骨质疏松、关节疾病或近期手术者，开始新运动前请先咨询医生。</div>
    </div>

    <div class="senior-section">
      <div class="senior-h">${icon('dumbbell', 16)}动作示范（分步图解）</div>
      <div class="senior-demos">${DEMO_HTML}</div>
      <p class="senior-lead" style="margin:0;font-size:12px">本站零依赖、可离线，动作示范以分步图解呈现；需要视频跟练时，请通过下方权威机构的官方渠道观看，以官方发布为准。</p>
      <div class="senior-video-links">
        <a class="btn ghost sm" href="https://www.sport.gov.cn/" target="_blank" rel="noopener noreferrer">${icon('play', 15)}国家体育总局·全民健身官方平台</a>
        <a class="btn ghost sm" href="https://www.who.int/zh/news-room/fact-sheets/detail/physical-activity" target="_blank" rel="noopener noreferrer">${icon('play', 15)}世卫组织身体活动指南</a>
      </div>
    </div>

    <div class="senior-section">
      <div class="senior-h">${icon('book', 16)}参考资料（权威来源）</div>
      <ul class="senior-refs">
        <li>世界卫生组织《关于身体活动和久坐行为的指南》（2020）：<a href="https://iris.who.int/bitstream/handle/10665/336656/9789240032156-chi.pdf" target="_blank" rel="noopener noreferrer">中文版 PDF</a>；<a href="https://www.who.int/zh/news-room/fact-sheets/detail/physical-activity" target="_blank" rel="noopener noreferrer">身体活动实况报道</a>。</li>
        <li>《中国人群身体活动指南（2021）》（中国疾病预防控制中心、国家体育总局体育科学研究所等编写，人民卫生出版社）。</li>
        <li>国家体育总局《全民健身指南》及科学健身指导科普资料（<a href="https://www.sport.gov.cn/" target="_blank" rel="noopener noreferrer">sport.gov.cn</a>）。</li>
        <li>美国运动医学会（ACSM）《老年人运动测试与处方指南》及相关立场声明。</li>
        <li>中国疾病预防控制中心（<a href="https://www.chinacdc.cn/" target="_blank" rel="noopener noreferrer">chinacdc.cn</a>）慢病防控与科学健身科普。</li>
      </ul>
      <p class="senior-refs" style="margin:0">说明：本模块内容用于健康科普与运动引导，不构成医疗建议；个体情况请遵医嘱。</p>
    </div>`;

  return openModal({
    title: '中老年运动建议',
    subtitle: '面向 50 岁左右 · 内容参考权威指南，仅供健康科普',
    size: 'lg',
    body,
    actions: [{ label: '我知道了', variant: 'primary', onClick: ({ close }) => close() }],
  });
}

let _wired = false;
function wire() {
  if (_wired) return;
  _wired = true;
  document.addEventListener('click', (e) => {
    const btn = e.target instanceof Element ? e.target.closest('[data-senior-open]') : null;
    if (!btn) return;
    e.preventDefault();
    openSuggestions();
  });
}
wire();