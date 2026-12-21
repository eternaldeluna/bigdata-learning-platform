/* 智能助教使用的课程知识增强内容：对比辨析、快捷问题与学习路径。 */
window.LEARNING_CONTENT = {
  comparisons: [
    {
      title: "HDFS 与 HBase 的区别",
      a: { name: "HDFS", aliases: ["hdfs", "分布式文件系统"] },
      b: { name: "HBase", aliases: ["hbase"] },
      intro: "一句话：HDFS 解决「海量文件怎么存」，HBase 解决「海量数据怎么按行键快速读写」。HBase 建在 HDFS 之上，并不与 HDFS 竞争。",
      rows: [
        ["定位", "分布式文件系统", "构建在 HDFS 上的列族数据库"],
        ["数据模型", "目录、文件、数据块", "表、行键、列族、列限定符、时间戳"],
        ["访问模式", "大文件顺序、流式访问，高吞吐", "按行键随机读写与范围扫描，低延迟"],
        ["底层关系", "直接管理 DataNode 上的数据块", "数据文件存放在 HDFS，用 LSM 树组织"],
        ["适合场景", "海量文件的离线存储、批处理输入", "海量稀疏数据、高并发随机读写"],
        ["主要局限", "不擅长低延迟随机写与大量小文件", "不擅长复杂多表 Join 和跨行强事务"]
      ]
    },
    {
      title: "MapReduce 与 Spark 的区别",
      a: { name: "MapReduce", aliases: ["mapreduce", "mr"] },
      b: { name: "Spark", aliases: ["spark", "rdd"] },
      intro: "一句话：MapReduce 把每一步计算落盘，Spark 尽量把中间结果留在内存，并用 DAG 合并计算。",
      rows: [
        ["核心抽象", "Map / Reduce 两个阶段", "RDD、DataFrame，有向无环图 DAG"],
        ["中间结果", "通常写回 HDFS，下一轮再读", "优先缓存到内存，Shuffle 时落盘"],
        ["迭代计算", "每轮启动作业、反复读写磁盘", "保留血缘与缓存，迭代更高效"],
        ["延迟与吞吐", "吞吐优先，延迟较高", "交互与迭代场景延迟更低"],
        ["资源特点", "对内存要求相对低、成熟稳定", "吃内存、重调优，需关注 OOM 与数据倾斜"],
        ["适合场景", "一次性超大批处理、稳定优先", "迭代机器学习、交互式分析、多阶段数据处理"]
      ]
    },
    {
      title: "Hive 与 MySQL 的区别",
      a: { name: "Hive", aliases: ["hive", "hiveql"] },
      b: { name: "MySQL", aliases: ["mysql", "关系数据库", "关系型数据库"] },
      intro: "一句话：Hive 是面向离线分析的 SQL 翻译器，MySQL 是面向在线事务的数据库。",
      rows: [
        ["定位", "数据仓库，离线批量分析", "关系数据库，在线事务处理"],
        ["数据位置", "数据在 HDFS，元数据在 Metastore", "数据与索引由数据库自身管理"],
        ["执行方式", "把 HiveQL 编译为分布式作业", "数据库执行引擎直接执行"],
        ["延迟", "分钟级到小时级，高吞吐", "毫秒级到秒级，低延迟"],
        ["更新能力", "不适合高频单行更新", "支持事务与频繁增删改"],
        ["典型场景", "日志分析、报表、数据仓库 ETL", "交易、订单、账户等业务系统"]
      ]
    },
    {
      title: "批处理与流计算的区别",
      a: { name: "批处理", aliases: ["批处理", "batch", "mapreduce"] },
      b: { name: "流计算", aliases: ["流计算", "流处理", "stream", "flink", "storm"] },
      intro: "一句话：批处理处理「已经到齐的数据」，流计算处理「持续到达的数据」。",
      rows: [
        ["数据形态", "有界数据集", "无界数据流"],
        ["触发方式", "数据到齐后作业调度", "数据到达即持续处理"],
        ["目标", "高吞吐、批量正确性", "低延迟、持续产出结果"],
        ["时间语义", "通常按批处理时间", "事件时间 / 处理时间，需要水位线处理乱序"],
        ["容错侧重点", "任务失败重试、重算分片", "状态快照、Checkpoint、Exactly-Once"],
        ["典型引擎", "MapReduce、Spark 批处理", "Flink、Storm、Spark Streaming"]
      ]
    },
    {
      title: "关系数据库与 NoSQL 的区别",
      a: { name: "关系数据库", aliases: ["关系数据库", "关系型数据库", "mysql", "rdbms"] },
      b: { name: "NoSQL", aliases: ["nosql", "非关系"] },
      intro: "一句话：关系数据库以强模式和事务见长，NoSQL 以灵活模型和横向扩展见长，实际系统往往互补。",
      rows: [
        ["数据模型", "二维表、固定模式、外键关联", "键值、列族、文档、图等灵活模型"],
        ["事务与一致性", "ACID，强一致为主", "常按 BASE 设计，偏向最终一致"],
        ["扩展方式", "纵向扩展为主，也可分库分表", "原生面向横向扩展"],
        ["查询能力", "复杂多表 Join、聚合成熟", "按访问模式优化，复杂关联较弱"],
        ["典型产品", "MySQL、PostgreSQL、Oracle", "Redis、HBase、MongoDB、Neo4j"],
        ["适合场景", "交易、账务、强关系业务", "海量日志、内容、会话、关系网络"]
      ]
    },
    {
      title: "NameNode 与 SecondaryNameNode 的区别",
      a: { name: "NameNode", aliases: ["namenode", "主节点"] },
      b: { name: "SecondaryNameNode", aliases: ["secondarynamenode", "secondary name node"] },
      intro: "一句话：NameNode 管元数据，SecondaryNameNode 帮它合并日志和镜像，但不是热备。",
      rows: [
        ["角色", "HDFS 主节点，管理命名空间与块映射", "辅助角色，定期合并 EditLog 与 FSImage"],
        ["是否保存数据块", "不保存实际数据，只保存元数据", "同样不保存数据块"],
        ["故障接管", "生产环境需 Active/Standby 双 NameNode 做 HA", "不能替代 NameNode 热备，不实时同步最新状态"],
        ["主要价值", "决定文件如何映射到 DataNode 数据块", "减少 NameNode 重启时回放编辑日志的时间"]
      ]
    },
    {
      title: "RDD 与 DataFrame 的区别",
      a: { name: "RDD", aliases: ["rdd"] },
      b: { name: "DataFrame", aliases: ["dataframe", "dataset"] },
      intro: "一句话：RDD 是更底层的弹性分布式数据集，DataFrame 在其上增加了 schema 与 Catalyst 优化。",
      rows: [
        ["数据结构", "分布式的元素集合，不强制 schema", "带 schema 的分布式行集合，类似表"],
        ["优化方式", "依赖开发者安排算子与缓存", "Catalyst 优化器可重排、裁剪、选择连接策略"],
        ["编程语言", "函数式算子 map / filter / reduce", "SQL 风格与 DataFrame API"],
        ["存储效率", "JVM 对象开销相对大", "列式存储与编码更省内存、扫描更快"],
        ["适用场景", "非结构化数据、细粒度控制", "结构化 / 半结构化数据的分析、SQL 查询"]
      ]
    }
  ],

  quickPrompts: [
    "用生活例子解释 4V 特征",
    "HDFS 和 HBase 有什么区别？",
    "帮我梳理 Spark 的 RDD 与 DAG",
    "生成一份适合我的学习计划",
    "给我出一道 Hive 的题"
  ],

  capabilityCards: [
    { icon: "book", title: "概念精讲", desc: "把 13 章知识点讲成自己的话" },
    { icon: "compare", title: "对比辨析", desc: "理清易混技术之间的边界" },
    { icon: "quiz", title: "随堂出题", desc: "从 78 道课程习题中即时练习" },
    { icon: "plan", title: "学习规划", desc: "根据进度与薄弱点安排下一步" }
  ],

  plans: [
    { name: "概念起步 · 2 天", days: 2, focus: [1, 2], desc: "先建立坐标系：4V、计算模式、Hadoop 生态。" },
    { name: "存储主线 · 4 天", days: 4, focus: [3, 4, 5, 6], desc: "沿着 HDFS → HBase → NoSQL → 云数据库理解「数据放哪儿」。" },
    { name: "计算进阶 · 5 天", days: 5, focus: [7, 8, 9], desc: "从 MapReduce 的磁盘计算走到 Spark 的内存计算。" },
    { name: "实时与图 · 3 天", days: 3, focus: [10, 11], desc: "掌握流计算的时间语义与图计算的 BSP 模型。" },
    { name: "应用闭环 · 3 天", days: 3, focus: [12, 13], desc: "用可视化表达结论，把技术放回行业场景。" }
  ]
};
