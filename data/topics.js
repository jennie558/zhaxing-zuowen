/**
 * 议论文话题池（window.ARGUE_TOPICS）
 *
 * 【定位】对话苏格 v2 专用。与真题（data/exams.js）彻底解耦——
 *   对话苏格练的是「通用议论文思维」：把一个问题想清楚，拆成论证结构。
 *   审题训练库（data/questionBank.js）练的是「武汉材料作文的整体语意立意」。
 *   两者分工不同，不要混用。
 *
 * 【三类来源】source:
 *   common —— 初中阶段常见议论文话题（教材/通识层面的经典思辨题，无单一出处）
 *   exam5y —— 近5年（2021-2025）国内中考作文题中适合做议论文训练的话题
 *   hot1y  —— 近1年（2025-12 ~ 2026-12）可查证的社会热点
 *
 * 【真实性】exam5y / hot1y 每条都带 citation（出处 URL），2026-12-02 联网查证。
 *   宁可少收，不凭记忆编造真题或热点。common 类为经典话题，标注"通识话题·无单一出处"。
 *
 * 【字段】
 *   id / title / material(话题背景,可为空) / source / citation / sourceLabel / tension(核心矛盾点)
 *   可选 seedPoints：本地追问链的起手角度（无 Key 时本应提示配置，此字段留作后续扩展）
 */

window.ARGUE_TOPICS = [
  /* ========== 一、初中常见议论文话题（通识，无单一出处） ========== */
  {
    id: 'c-effort-choice',
    title: '努力与选择，哪一个更重要？',
    material: '有人说"努力比选择更重要"，也有人说"选择比努力更重要"。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '方向（选择）与投入（努力）能否割裂比较；比较的前提是什么'
  },
  {
    id: 'c-persist-change',
    title: '坚持与变通，是否矛盾？',
    material: '坚持是守住目标，变通是调整方法。有人主张"咬定青山不放松"，有人主张"穷则变，变则通"。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '守住目标与调整方法，何时该坚持、何时该变通'
  },
  {
    id: 'c-failure-growth',
    title: '失败是否是成功之母？',
    material: '"失败是成功之母"常被引用，但失败本身并不会自动带来成功。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '失败的价值从哪里来：经历本身，还是对经历的反思'
  },
  {
    id: 'c-rule-warmth',
    title: '规则与温情，能否两全？',
    material: '公共生活需要规则，人情社会讲究温情。两者冲突时如何取舍？',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '普遍规则与具体情境中的人情，边界在哪里'
  },
  {
    id: 'c-solitude-communion',
    title: '独处与合群，哪种更可贵？',
    material: '有人享受独处的清醒，有人看重合群的力量。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '独立思考与群体归属，是否非此即彼'
  },
  {
    id: 'c-talent-diligence',
    title: '天赋与勤奋，哪个更决定成就？',
    material: '承认天赋的差异，是否削弱勤奋的意义？',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '先天天赋与后天努力，各自的作用边界'
  },
  {
    id: 'c-ideal-reality',
    title: '理想与现实之间，该如何自处？',
    material: '理想照亮现实，现实检验理想。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '坚守理想与接受现实，如何不落入空想或妥协'
  },
  {
    id: 'c-responsibility',
    title: '责任是被动承担，还是主动选择？',
    material: '责任常被说成"分内之事"，但它是否只能是被动的义务？',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '外在义务与内在担当的区别'
  },
  {
    id: 'c-question-answer',
    title: '提出问题是否比解决问题更重要？',
    material: '在信息极易获取的时代，答案随处可得，而好问题稀缺。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '提问能力与求解能力，何者更稀缺、更根本'
  },
  {
    id: 'c-small-great',
    title: '平凡能否孕育伟大？',
    material: '伟大常被视为遥不可及，但许多伟大出自平凡岗位。',
    source: 'common',
    sourceLabel: '常见议论文话题',
    citation: '',
    tension: '平凡的日常与伟大的价值，距离有多远'
  },

  /* ========== 二、近5年中考话题（2021-2025，联网查证带出处） ========== */
  {
    id: 'e2021-wuhan-reality',
    title: '一切从实际出发',
    material: '毛泽东未照搬俄国经验、立足国情走"农村包围城市"；邓小平未固守旧体制、依中国实情确定改革开放。大到民族复兴，小到个人发展，都需要一切从实际出发。',
    source: 'exam5y',
    sourceLabel: '2021·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '现成经验／本本 vs 具体实际：照搬与固守如何被打破'
  },
  {
    id: 'e2021-suzhou-spirit',
    title: '人是要有一点精神的',
    material: '颜回、范仲淹、赵一曼等精神令人感动、向往，然而一旦遇到具体问题需要作出选择时，人们往往又会犹豫，甚至畏难不前。',
    source: 'exam5y',
    sourceLabel: '2021·江苏苏州中考',
    citation: 'https://edu.szonline.net/contents/20211008/20211074797.html',
    tension: '精神信念 vs 现实选择中的犹豫畏难'
  },
  {
    id: 'e2021-shanghai-interesting',
    title: '比看上去更有意思',
    material: '《现代汉语词典》释"有意思"为"有意义，耐人寻味"，生活中的人、事、物大多如此。',
    source: 'exam5y',
    sourceLabel: '2021·上海中考',
    citation: 'https://m.zhongkao.com/e/20210619/60cdb6531ea96.shtml',
    tension: '表面印象 vs 深层价值："比"字要求的再思考'
  },
  {
    id: 'e2022-wuhan-dignity',
    title: '善意的尊严',
    material: '快餐店设"套餐A"：点此套餐即默认为需要帮助者，餐馆免费供餐，也保护了需要帮助的人的尊严。',
    source: 'exam5y',
    sourceLabel: '2022·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '善意帮扶 vs 受助者尊严的平等保护'
  },
  {
    id: 'e2022-baotou-persist',
    title: '不变的是跋涉与开始',
    material: '汪国真："理想与现实之间，不变的是跋涉；暗淡与辉煌之间，不变的是开始。""走下去，便愈接近另一个境地。"',
    source: 'exam5y',
    sourceLabel: '2022·内蒙古包头中考',
    citation: 'https://m.51jiaoxi.com/doc-13445207.html',
    tension: '遥远理想 vs 当下每一步的坚持'
  },
  {
    id: 'e2022-zhenjiang-really',
    title: '其实是优点／特点／缺点',
    material: '"其实是优点""其实是特点""其实是缺点"三选一，自我认知由偏颇走向合理。',
    source: 'exam5y',
    sourceLabel: '2022·江苏镇江中考',
    citation: 'https://www.toutiao.com/article/7110188480256442895/',
    tension: '固有自我评价 vs 被重新发现的真相'
  },
  {
    id: 'e2023-wuhan-love',
    title: '尽责的爱',
    material: '爱不是索求，爱是尽责……尽责的爱，往往能带来更多的爱。',
    source: 'exam5y',
    sourceLabel: '2023·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '索取回报 vs 无条件尽责'
  },
  {
    id: 'e2023-jinhua-sun',
    title: '天上会不会有两个太阳',
    material: '小孩问："天上会不会有两个太阳？"大人说："天上怎么会有两个太阳？"据此写联想与思考。',
    source: 'exam5y',
    sourceLabel: '2023·浙江金华中考',
    citation: 'https://m.zhongkao.com/e/20230616/648c088bbc77a.shtml',
    tension: '好奇质疑 vs 常识定论（"可能"与"不可能"之间的思辨）'
  },
  {
    id: 'e2023-jiangxi-cloud',
    title: '和白云在一起的我',
    material: '湖水为青山照相，青山说："还得谢谢白云，我从不知道，和白云在一起，我是如此的美丽。"',
    source: 'exam5y',
    sourceLabel: '2023·江西中考',
    citation: 'https://www.zhongkao.com/e/20240625/667a7fa651b08.shtml',
    tension: '孤立的自我认知 vs 他者映照下的自我发现'
  },
  {
    id: 'e2024-wuhan-meaning',
    title: '发现意义，摆脱沮丧',
    material: '诗词大会落后小组查漏补缺，"发现意义，往往能让我们摆脱困境带来的沮丧，积极地面对生活"。',
    source: 'exam5y',
    sourceLabel: '2024·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '客观失利 vs 主观意义重构'
  },
  {
    id: 'e2024-changzhou-oldnew',
    title: '那么旧，那样新',
    material: '《那么旧，那样新》——须切中"旧"与"新"两重属性。',
    source: 'exam5y',
    sourceLabel: '2024·江苏常州中考',
    citation: 'https://m.zhongkao.com/e/20240618/667129ad13955.shtml',
    tension: '旧（传统积淀）vs 新（创新变化）'
  },
  {
    id: 'e2024-chengdu-win-greet',
    title: '赢与迎',
    material: '"赢"是歌手的一段路，"迎"是歌手的最终目的地；可选两个或其中一个自拟题目。',
    source: 'exam5y',
    sourceLabel: '2024·四川成都中考',
    citation: 'https://www.zhongkao.com/e/20240613/666a753050f82.shtml',
    tension: '结果之"赢" vs 过程之"迎"'
  },
  {
    id: 'e2025-wuhan-try',
    title: '试一试，方能获得真知',
    material: '小凌发现演讲稿不同于议论文，"心中要有听众，才会有说服力和感染力"，"真知还是要靠实践得来"。',
    source: 'exam5y',
    sourceLabel: '2025·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '纸上所得／间接经验 vs 亲身实践出真知'
  },
  {
    id: 'e2025-yunnan-goodquestion',
    title: '这是一个好问题',
    material: '"在人工智能蓬勃发展的时代，会提问题往往比找到答案更重要……"请以"这是一个好问题"为题写一篇作文。',
    source: 'exam5y',
    sourceLabel: '2025·云南中考',
    citation: 'https://m.zhongkao.com/zxszw/mtzw',
    tension: '提问能力 vs 现成答案（AI时代何种能力更值钱）'
  },
  {
    id: 'e2025-shandong-chest',
    title: '挺起胸膛',
    material: '"挺起胸膛，是身体直立的姿势，是内心坚定、积极进取的姿态。它是面对困难时的坚毅，是肩扛责任时的担当……"',
    source: 'exam5y',
    sourceLabel: '2025·山东中考（省统考）',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '外在压力 vs 内在坚定与担当'
  },
  {
    id: 'e2025-jinan-dare',
    title: '敢于做比准备好更重要',
    material: '《有时候敢于做比准备好更重要》。',
    source: 'exam5y',
    sourceLabel: '2025·山东济南中考',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '勇气与即刻行动 vs 万事俱备的准备'
  },
  {
    id: 'e2025-lianyungang-read-walk',
    title: '读万卷书，行万里路',
    material: '《读万卷书，行万里路》（指定议论文）。',
    source: 'exam5y',
    sourceLabel: '2025·江苏连云港中考',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '书本间接经验 vs 行路实践'
  },

  /* ========== 三、近1年社会热点（2025-12 ~ 2026-12，联网查证带出处） ========== */
  {
    id: 'h-paralympics-2025',
    title: '残运会上的出彩生命',
    material: '全国第十二届残运会暨第九届特奥会在深圳闭幕，粤港澳首次联合承办，7824名运动员参赛，超15项世界纪录、156项全国纪录。',
    source: 'hot1y',
    sourceLabel: '2025-12 · 社会热点',
    citation: 'https://news.qq.com/rain/a/20251216A01FP900',
    tension: '自强不息与平等包容：接纳差异，让每个生命获得出彩机会'
  },
  {
    id: 'h-springfestival-tech-2026',
    title: '春晚里的科技与文化味',
    material: '央视春晚融合文化味与科技感：机器人演武术《武BOT》、AI生成《丝路古韵》水墨国风、小品《奶奶的最爱》聚焦机器人进家庭。',
    source: 'hot1y',
    sourceLabel: '2026-02 · 社会热点',
    citation: 'https://www.news.cn/politics/20260217/887104021e9040f49e3c78e21ebb0c08/c.html',
    tension: '科技与人文、传统与创新：技术如何滋养而非冲淡文化'
  },
  {
    id: 'h-shenzhou23-2026',
    title: '仰望星空与脚踏实地',
    material: '神舟二十三号载人飞船发射，首次挑战3.5小时径向快速交会对接，并首次在轨连续两代培育水稻。',
    source: 'hot1y',
    sourceLabel: '2026-05 · 社会热点',
    citation: 'https://www.cmse.gov.cn/fxrw/SZ23/mtjj/202605/t20260526_57573.html',
    tension: '创新探索与脚踏实地：仰望星空须以反复演练为基'
  },
  {
    id: 'h-goodpeople-2026',
    title: '平凡善举的分量',
    material: '2026年第一批"中国好人榜"在邢台揭晓，151人上榜，含守诺38载免费捎带超5万件物品的程卫权等。',
    source: 'hot1y',
    sourceLabel: '2026-06 · 社会热点',
    citation: 'https://paper.people.com.cn/rmrbhwb/pad/content/202606/13/content_30162742.html',
    tension: '平凡与伟大、个人与集体：坚守小善如何汇成社会暖流'
  },
  {
    id: 'h-exam-reform-2026',
    title: '从育分到育人',
    material: '多地中考改革推进：科目"瘦身"、道法历史等开卷、体育分值提高，强调从"育分"转向"育人"。',
    source: 'hot1y',
    sourceLabel: '2026-06 · 社会热点',
    citation: 'https://edu.people.com.cn/BIG5/n1/2026/0623/c1006-40745442.html',
    tension: '规则与成长：考试评价如何服务人的全面发展'
  },
  {
    id: 'h-reusable-rocket-2026',
    title: '从造一次用一次到重复使用',
    material: '长征十号乙火箭首飞成功并首次实现一子级海上网系回收，AI正向设计使总装周期从三个月压缩至两周。',
    source: 'hot1y',
    sourceLabel: '2026-07 · 社会热点',
    citation: 'https://news.cctv.com/2026/09/18/ARTIWmy4vZDHAjZF6Isa8Fii260918.shtml',
    tension: '创新与传承：从"造一次用一次"到可重复使用'
  },
  {
    id: 'h-blink-tech-2026',
    title: '两次眨眼点亮台灯',
    material: '上海14岁少年张尊凯历经97天、147次失败研发"眨眼控制交互系统"，让瘫痪舅舅两次眨眼点亮台灯。',
    source: 'hot1y',
    sourceLabel: '2026-08 · 社会热点',
    citation: 'https://news.qq.com/rain/a/20260821A06OCC00',
    tension: '科技向善：技术进步与人文关怀如何相融'
  },
  {
    id: 'h-goodteen-2026',
    title: '可学可追的身边榜样',
    material: '2026年全国"新时代好少年"先进事迹在沈阳发布，推出50名（组）少年，主题"星火少年"。',
    source: 'hot1y',
    sourceLabel: '2026-08 · 社会热点',
    citation: 'https://www.xinhuanet.com/20260819/d7e9198db6a64b93b9a6d9eba21b556d/c.html',
    tension: '榜样引领与平凡成长：可学可追的身边力量'
  },
  {
    id: 'h-yangtze-2026',
    title: '守护一江碧水',
    material: '人民网"大思政课"推出"大江答卷"，武汉多校学生共上长江生态课；长江干流连续6年稳定达Ⅱ类水质，江豚种群回升。',
    source: 'hot1y',
    sourceLabel: '2026-09 · 社会热点',
    citation: 'https://hb.people.com.cn/BIG5/n2/2026/1009/c192237-41716814-4.html',
    tension: '生态保护与经济发展、个人微行动与集体守护'
  },
  {
    id: 'h-wuzhen-2026',
    title: '从会上网到善用网',
    material: '2026年世界互联网大会乌镇峰会面向青少年开展科普研学，945名青年志愿者服务；我国未成年网民达1.98亿。',
    source: 'hot1y',
    sourceLabel: '2026-11 · 社会热点',
    citation: 'https://view.inews.qq.com/k/20261105A06BFG00',
    tension: '从"会上网"到"善用网"：科技赋能与理性自律'
  }
];

/**
 * 话题来源显示名
 */
window.ARGUE_TOPIC_SOURCES = {
  common: '常见话题',
  exam5y: '近5年中考',
  hot1y: '近1年热点'
};
