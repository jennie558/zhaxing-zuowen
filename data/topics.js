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
    material: '中国革命生死存亡关头，毛泽东没有照搬俄国革命的成功经验，而是立足中国国情，确定了“农村包围城市”的革命道路；国民经济濒临崩溃之际，邓小平没有固守旧的经济体制，而是依据中国实情，确定了“改革开放”的发展道路。无论革命战争时期，还是改革开放年代，大到民族复兴，小到个人发展，都需要一切从实际出发。',
    source: 'exam5y',
    sourceLabel: '2021·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '现成经验／本本 vs 具体实际：照搬与固守如何被打破'
  },
  {
    id: 'e2021-suzhou-spirit',
    title: '人是要有一点精神的',
    material: '“箪食瓢饮，贫居陋巷，而能不改其乐”，是颜回的精神；“先天下之忧而忧，后天下之乐而乐”，是范仲淹的精神；“一世忠贞兴故国，满腔热血沃中华”，是赵一曼的精神……古往今来，优秀人物的精神令人感动，然而遇到具体问题需要选择时，往往又会犹豫，甚至畏难不前。',
    source: 'exam5y',
    sourceLabel: '2021·江苏苏州中考',
    citation: 'https://edu.szonline.net/contents/20211008/20211074797.html',
    tension: '精神信念 vs 现实选择中的犹豫畏难'
  },
  {
    id: 'e2021-shanghai-interesting',
    title: '比看上去更有意思',
    material: '《现代汉语词典》（第7版）对“有意思”有这样一种解释：有意义，耐人寻味。生活中的人、事、物，大多如此。请以“比看上去更有意思”为题，写一篇不少于600字左右的文章。',
    source: 'exam5y',
    sourceLabel: '2021·上海中考',
    citation: 'https://m.zhongkao.com/e/20210619/60cdb6531ea96.shtml',
    tension: '表面印象 vs 深层价值："比"字要求的再思考'
  },
  {
    id: 'e2022-wuhan-dignity',
    title: '善意的尊严',
    material: '某地一家饭店承诺为有需要的人提供免费晚餐，求助者只需进店告诉店员点“套餐A”，店员就会端上一大碗热乎乎的牛肉面，吃完直接离开，不用付费。“套餐A”是一个有温度的代号，它的暖心之处在于：店家平等地对待求助者，顾及了求助者的颜面，呵护了他们的尊严。',
    source: 'exam5y',
    sourceLabel: '2022·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '善意帮扶 vs 受助者尊严的平等保护'
  },
  {
    id: 'e2022-baotou-persist',
    title: '不变的是跋涉与开始',
    material: '你欲看得好风景，便该在当下迈开步来走。能够走路，是世上最美之事。每走一步都有收获。走下去，便愈接近另一个境地，你会一步步接近心中的目标。汪国真曾说：“理想与现实之间，不变的是跋涉；暗淡与辉煌之间，不变的是开始。”',
    source: 'exam5y',
    sourceLabel: '2022·内蒙古包头中考',
    citation: 'https://m.51jiaoxi.com/doc-13445207.html',
    tension: '遥远理想 vs 当下每一步的坚持'
  },
  {
    id: 'e2022-zhenjiang-really',
    title: '其实是优点／特点／缺点',
    material: '特点是人或动物所具有的独特的地方，但生活中却常常有这样的现象：明明是特点，却被误认为优点或缺点；明明是优点，却被误认为缺点或特点。请以“其实是特点”“其实是优点”或“其实是缺点”写一篇文章。',
    source: 'exam5y',
    sourceLabel: '2022·江苏镇江中考',
    citation: 'https://www.toutiao.com/article/7110188480256442895/',
    tension: '固有自我评价 vs 被重新发现的真相'
  },
  {
    id: 'e2023-wuhan-love',
    title: '尽责的爱',
    material: '爸爸对小伟说：“妈妈这么爱你，你一定要好好学习，回报妈妈。”妈妈连忙说：“妈妈为你付出的一切，是在做分内的事，不是为了你的回报。”小伟听了说：“妈妈，你真好！”是啊，爱不是索求，爱是尽责。',
    source: 'exam5y',
    sourceLabel: '2023·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '索取回报 vs 无条件尽责'
  },
  {
    id: 'e2023-jinhua-sun',
    title: '天上会不会有两个太阳',
    material: '小孩：天上会不会有两个太阳？大人：天上怎么会有两个太阳？根据这幅漫画，你有哪些联想与思考？想到哪些经历，引发你怎样的思考？写一篇文章。',
    source: 'exam5y',
    sourceLabel: '2023·浙江金华中考',
    citation: 'https://m.zhongkao.com/e/20230616/648c088bbc77a.shtml',
    tension: '好奇质疑 vs 常识定论（"可能"与"不可能"之间的思辨）'
  },
  {
    id: 'e2023-jiangxi-cloud',
    title: '和白云在一起的我',
    material: '湖水对青山说：“我给你照了一张相。”青山说：“谢谢！还得谢谢白云，我从不知道，和白云在一起，我是如此的美丽。”记忆中，你一定也有喜欢的合影，你的合影是否也如青山白云的合影一般美丽？是否还藏着难忘的故事？',
    source: 'exam5y',
    sourceLabel: '2023·江西中考',
    citation: 'https://www.zhongkao.com/e/20240625/667a7fa651b08.shtml',
    tension: '孤立的自我认知 vs 他者映照下的自我发现'
  },
  {
    id: 'e2024-wuhan-meaning',
    title: '发现意义，摆脱沮丧',
    material: '班级组织“诗词大会”，第6组前三轮一直落后，组员沮丧，有人想退赛。组长说：“与其说这是在竞赛，不如说是在帮助我们查漏补缺。只要弥补了这些缺漏，我们将无往不胜！”小组成员找到了竞赛失利的意义，重新燃起了斗志。',
    source: 'exam5y',
    sourceLabel: '2024·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '客观失利 vs 主观意义重构'
  },
  {
    id: 'e2024-changzhou-oldnew',
    title: '那么旧，那样新',
    material: '旧有旧的味道，新有新的魅力。生活中，那些旧建筑、旧物件、旧故事……常会给我们呈现新面貌、新形态，带来新体验、新认知，催生新发展、新思考。请以“那么旧，那样新”为题，写一篇文章。',
    source: 'exam5y',
    sourceLabel: '2024·江苏常州中考',
    citation: 'https://m.zhongkao.com/e/20240618/667129ad13955.shtml',
    tension: '旧（传统积淀）vs 新（创新变化）'
  },
  {
    id: 'e2024-chengdu-win-greet',
    title: '赢与迎',
    material: '赢，只是歌手的一段路。迎，才是音乐的目的地。围绕“赢”与“迎”，两个字可选其一，可都选，题目自拟进行写作。',
    source: 'exam5y',
    sourceLabel: '2024·四川成都中考',
    citation: 'https://www.zhongkao.com/e/20240613/666a753050f82.shtml',
    tension: '结果之"赢" vs 过程之"迎"'
  },
  {
    id: 'e2025-wuhan-try',
    title: '试一试，方能获得真知',
    material: '班级举办演讲比赛，小凌想用写好的议论文演讲，老师说：“欲知，且试。”赛后小凌说：“现在我明白了，演讲稿不同于议论文，心中要有听众，才会有说服力和感染力。”老师说：“真知还是要靠实践得来。”试一试，方能获得真知。',
    source: 'exam5y',
    sourceLabel: '2025·湖北武汉中考',
    citation: 'https://news.qq.com/rain/a/20260620A04LPD00',
    tension: '纸上所得／间接经验 vs 亲身实践出真知'
  },
  {
    id: 'e2025-yunnan-goodquestion',
    title: '这是一个好问题',
    material: '在人工智能蓬勃发展的时代，会提问题往往比找到答案更重要。一个好问题能启发我们思考，帮助我们突破思维的瓶颈、拨开心灵的迷雾……请以“这是一个好问题”为题写一篇作文。',
    source: 'exam5y',
    sourceLabel: '2025·云南中考',
    citation: 'https://m.zhongkao.com/zxszw/mtzw',
    tension: '提问能力 vs 现成答案（AI时代何种能力更值钱）'
  },
  {
    id: 'e2025-shandong-chest',
    title: '挺起胸膛',
    material: '挺起胸膛，是身体直立的姿势，是内心坚定、积极进取的姿态。它是面对困难时的坚毅，是肩扛责任时的担当，是风雨中的从容淡定，是奋斗时的自信昂扬……每个平凡人都挺起胸膛，便汇聚成最磅礴的力量。',
    source: 'exam5y',
    sourceLabel: '2025·山东中考（省统考）',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '外在压力 vs 内在坚定与担当'
  },
  {
    id: 'e2025-jinan-dare',
    title: '敢于做比准备好更重要',
    material: '有时候，“敢开始”比“准备好”更重要。以上材料引发了你怎样的联想和思考？请根据体验和感悟，写一篇文章。',
    source: 'exam5y',
    sourceLabel: '2025·山东济南中考',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '勇气与即刻行动 vs 万事俱备的准备'
  },
  {
    id: 'e2025-lianyungang-read-walk',
    title: '读万卷书，行万里路',
    material: '有人说要“读万卷书，行万里路”，也有人说“读万卷书”就是“行万里路”。这引发了你怎样的联想和思考？请自拟题目，写一篇文章。',
    source: 'exam5y',
    sourceLabel: '2025·江苏连云港中考',
    citation: 'https://news.qq.com/rain/a/20250621A0633P00',
    tension: '书本间接经验 vs 行路实践'
  },

  /* ========== 三、近1年社会热点（2025-12 ~ 2026-12，联网查证带出处） ========== */
  {
    id: 'h-paralympics-2025',
    title: '残运会上的出彩生命',
    material: '12月15日晚，全国第十二届残运会暨第九届特奥会在广东深圳闭幕，粤港澳三地首次联合承办。运动员在田径、游泳、射击等项目中，共创超15项世界纪录、156项全国纪录。浙江队蒋裕燕夺9金，四川队董超、山东队徐兴尚各获7金。',
    source: 'hot1y',
    sourceLabel: '2025-12 · 社会热点',
    citation: 'https://news.qq.com/rain/a/20251216A01FP900',
    tension: '自强不息与平等包容：接纳差异，让每个生命获得出彩机会'
  },
  {
    id: 'h-springfestival-tech-2026',
    title: '春晚里的科技与文化味',
    material: '2月16日晚，央视2026年春节联欢晚会播出。具身机器人在武术节目《武BOT》中化身“武林高手”，小品《奶奶的最爱》聚焦机器人融入家庭生活，舞蹈《丝路古韵》重现千年壁画飞天乐舞。截至当日24时，全媒体直播累计触达用户6.77亿人，海外落地媒体近4000家。',
    source: 'hot1y',
    sourceLabel: '2026-02 · 社会热点',
    citation: 'https://www.news.cn/politics/20260217/887104021e9040f49e3c78e21ebb0c08/c.html',
    tension: '科技与人文、传统与创新：技术如何滋养而非冲淡文化'
  },
  {
    id: 'h-shenzhou23-2026',
    title: '仰望星空与脚踏实地',
    material: '5月24日晚，长征二号F遥二十三运载火箭在酒泉将神舟二十三号载人飞船送入预定轨道。飞船首次挑战3.5小时快速交会对接模式下的径向交会对接。空间应用系统上行9项科学实验，随船水稻将先收获、再用收获的种子种一茬，实现首次在轨连续两代水稻培养。',
    source: 'hot1y',
    sourceLabel: '2026-05 · 社会热点',
    citation: 'https://www.cmse.gov.cn/fxrw/SZ23/mtjj/202605/t20260526_57573.html',
    tension: '创新探索与脚踏实地：仰望星空须以反复演练为基'
  },
  {
    id: 'h-goodpeople-2026',
    title: '平凡善举的分量',
    material: '6月11日，“中国好人榜”发布仪式在河北邢台举办，揭晓2026年第一批榜单，151名助人为乐、见义勇为、诚实守信、敬业奉献、孝老爱亲的身边好人上榜。其中有守诺38载、为群众免费捎带超5万件物品的程卫权，有身残志坚、帮助百余名残疾人稳定就业的独臂村民周毛根。',
    source: 'hot1y',
    sourceLabel: '2026-06 · 社会热点',
    citation: 'https://paper.people.com.cn/rmrbhwb/pad/content/202606/13/content_30162742.html',
    tension: '平凡与伟大、个人与集体：坚守小善如何汇成社会暖流'
  },
  {
    id: 'h-exam-reform-2026',
    title: '从育分到育人',
    material: '2026年多地中考改革：北京化学、历史、地理、生物“小四门”改为考查科目、以等级呈现，不计入总分；长沙计分科目由10门减为8门；浙江社会学首次全省统一闭卷，重庆道法与历史合卷开卷。清远体育总分由65分增至90分，深圳物化实验操作分值由12分提至20分。',
    source: 'hot1y',
    sourceLabel: '2026-06 · 社会热点',
    citation: 'https://edu.people.com.cn/BIG5/n1/2026/0623/c1006-40745442.html',
    tension: '规则与成长：考试评价如何服务人的全面发展'
  },
  {
    id: 'h-reusable-rocket-2026',
    title: '从造一次用一次到重复使用',
    material: '全国先进制造业大会9月在北京召开。2026年7月，长征十号乙运载火箭首飞成功，一子级垂直返回，在海上回收平台以网系捕获方式成功回收，为我国首次实现火箭一子级可控回收、全球首次网系回收。通过AI正向设计，总装周期从三个月压缩至两周。',
    source: 'hot1y',
    sourceLabel: '2026-07 · 社会热点',
    citation: 'https://news.cctv.com/2026/09/18/ARTIWmy4vZDHAjZF6Isa8Fii260918.shtml',
    tension: '创新与传承：从"造一次用一次"到可重复使用'
  },
  {
    id: 'h-blink-tech-2026',
    title: '两次眨眼点亮台灯',
    material: '上海世外中学14岁学生张尊凯为帮助瘫痪卧床的舅舅，蹲在医院走廊画下第一版电路图，历经97天、41次算法迭代、147次失败，研发出“眨眼控制交互系统”。系统每秒4—5帧摄入眨眼，响应准确率达96.2%，让舅舅仅凭两次眨眼点亮台灯。',
    source: 'hot1y',
    sourceLabel: '2026-08 · 社会热点',
    citation: 'https://news.qq.com/rain/a/20260821A06OCC00',
    tension: '科技向善：技术进步与人文关怀如何相融'
  },
  {
    id: 'h-goodteen-2026',
    title: '可学可追的身边榜样',
    material: '8月19日，中央精神文明建设办公室等五部门在辽宁沈阳联合举办2026年全国“新时代好少年”先进事迹发布仪式，以“星火少年”为主题发布50名（组）好少年事迹。这50名（组）由学生自荐、互荐及老师、家长和社会推荐产生。杨利伟、李晓霞等嘉宾与他们面对面交流。',
    source: 'hot1y',
    sourceLabel: '2026-08 · 社会热点',
    citation: 'https://www.xinhuanet.com/20260819/d7e9198db6a64b93b9a6d9eba21b556d/c.html',
    tension: '榜样引领与平凡成长：可学可追的身边力量'
  },
  {
    id: 'h-yangtze-2026',
    title: '守护一江碧水',
    material: '9月22日，“同上一堂长江新歌思政大课——大江答卷”在人民网“大思政课”云平台开讲，武汉武珞路中学党委书记刘嫚带同学看长江十年变迁。长江干流水质连续6年稳定达到Ⅱ类，江豚种群数量持续回升。武汉城市职业学院生态护卫队60余名志愿者走进10多个沿江社区。',
    source: 'hot1y',
    sourceLabel: '2026-09 · 社会热点',
    citation: 'https://hb.people.com.cn/BIG5/n2/2026/1009/c192237-41716814-4.html',
    tension: '生态保护与经济发展、个人微行动与集体守护'
  },
  {
    id: 'h-wuzhen-2026',
    title: '从会上网到善用网',
    material: '2026年世界互联网大会乌镇峰会面向青少年开展“少年科小二”探博和公益科普研学，嘉兴市儿童观察团小记者走进“互联网之光”博览会。我国未成年网民规模达1.98亿，互联网普及率98.3%，城乡差距收窄至0.4个百分点。峰会集结945名青年志愿者，约85%是05后。',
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
