# 项目结构与扩展方式

## 构建流程

scripts/build.mjs 读取页面模板、样式、应用逻辑、路线规划器和旅行数据包。构建时会把这些内容与 Leaflet、MarkerCluster 一起内嵌到单文件 HTML。构建前会由 scripts/trip-data.mjs 校验数据包。

默认构建使用 examples/tibet-2027/trip.json。也可以把其他旅行数据包的 trip.json 作为第二个参数。examples/starter 提供了不绑定地区的最小模板。

~~~sh
node scripts/build.mjs dist/other-trip.html path/to/trip.json
~~~

数据包目录至少包含 trip.json 和 places.json。routes.json、images.json 和 assets/ 可以省略，构建器会分别使用空路线、空图片清单和图片占位。目录结构也可以在 trip.json 中设置 dataDir、assetDir 或 files。

## 数据职责

- trip.json 保存标题、日期、默认起终点、地区顺序、地图视野、底图服务、坐标显示方式、聚合规则、中转规则、图例和帮助文案。
- places.json 保存地点名称、地区、WGS84 坐标、类型、优先级、建议停留时间和备注。
- routes.json 保存页面初始显示的固定路线。
- images.json 以地点 ID 为键保存图片路径、图注、署名、许可和来源。
- assets/ 保存构建时内嵌的图片文件。

数据包还可以在 `trip.json` 中声明 `offlineBase`。构建器会从 `assets` 读取图片并嵌入 HTML，页面以 Leaflet 图片覆盖层显示它。`offlineBase.bounds` 使用 WGS84 的 `[[南界纬度, 西界经度], [北界纬度, 东界经度]]`。离线图片采用有再发布许可且已配准的真实地图栅格。

新增地点时只需在 places.json 增加记录，并按需在 images.json 增加图片。新增交通节点时把 category 设为 hub，它会自动进入起点和终点候选列表。适合过夜的景点用 `overnightRecommended` 和 `overnightNote` 标记，不需要额外创建住宿点。只用于路线中转且不想显示的地点可设置 `mapVisible: false`。需要改变路线顺序或合并方式时，在 trip.json 调整 planner，不需要修改 route-planner.js。`planner` 的每日参数驱动时间线和可行性检查，`map.geocoder` 驱动地点搜索。scripts/validate-data.mjs 可以在构建前检查引用和文件路径。

应用状态继续保留 `itinerary` 字符串 ID 数组，同时保存可选的 `itineraryPlan` 详细记录。这样旧备份和现有数据包仍然可以读取，新功能只扩展本地状态和 JSON 备份结构。桌面端景点详情使用地图内的右侧信息栏，移动端使用底部抽屉，两者共享 `popupHtml()` 的内容和操作按钮。侧边栏收起只改变页面布局，不改变地点筛选或状态。

景点和图片资料的来源、字段和 agent 工作流程见 [景点调研与图片资源指引](景点调研与图片资源指引.md) 与 [Place Research and Image Resource Guide](research-and-image-guide.en.md)。

## 路线规划

src/route-planner.js 不包含特定地区名称。它接收地点、选中的地点 ID、起点、终点和旅行配置，返回路线节点、景点顺序、聚合分组以及选中景点中的住宿建议。页面通过 TravelMapRoutePlanner 使用它，并保留 TibetRoutePlanner 作为旧数据包的兼容别名。

通用配置支持以下内容。

- clusterRules 设置锚点和聚合半径
- areaProfiles 设置进入锚点、沿途节点、离开节点和返回节点
- areaOrder 与 startAreaOrders 设置跨地区访问顺序
- endpointOrder 设置起终点候选排序
- skipAfterWhenEndAreaIn 可以在终点位于指定区域时省略某个区域的返回点，适合北疆这类可以从南延地区结束行程的环线。

规划器只负责生成路线节点。在线道路几何和里程匹配由 src/routes.js 调用 OSRM 完成，服务失败时保留直线示意。

## 页面状态

`src/app.js` 仅定义共享上下文和入口。构建脚本按依赖顺序合并浏览器模块与样式，分享版不需要模块服务器。浏览器本地存储键来自 trip.json 的 storageKey。修改状态结构时需要保留旧数据迁移。

地点坐标和导出数据统一使用 WGS84。starter 默认使用 OpenStreetMap 和 Esri 的全球底图，地图显示也使用 WGS84。西藏示例在 `trip.json` 中把 `map.provider` 设为 `amap`，把 `map.coordinateSystem` 设为 `gcj02`，页面只在绘制图钉、路线和地图点击位置时转换显示坐标。其他地区可以继续使用 starter 配置，也可以在 `map.baseLayers` 中配置当地瓦片服务。

## 地图服务配置

`map.provider` 用于选择默认服务行为，当前内置 `osm` 和 `amap` 两种默认配置。`map.coordinateSystem` 支持 `wgs84` 和 `gcj02`。道路图和卫星图可以通过 `map.baseLayers.road`、`map.baseLayers.satellite` 自定义，单个图层需要提供 Leaflet 瓦片 URL，也可以在 `layers` 数组中叠加多个图层。自定义搜索链接放在 `map.search.urlTemplate`，可使用 `{query}`、`{lat}` 和 `{lng}` 占位符。

西藏和北疆示例都展示了 `offlineBase`。它们默认打开“离线”底图，在线路网和卫星图显式使用高德与 GCJ-02 显示坐标。断网或在线瓦片加载失败时，页面会自动切回内嵌底图。离线底图适合展示区域关系和固定建议路线，不能替代实时导航。项目不在运行时批量缓存在线瓦片，单文件发布时应优先准备一张有明确来源和许可的区域级离线图。

使用国外地区时，请从 `examples/starter/trip.json` 开始，保留 `wgs84`，再按照地图服务许可替换瓦片 URL。只有使用明确要求 GCJ-02 的中国地图服务时才配置 `gcj02`。

## 验证

- pnpm check 检查主要脚本语法
- pnpm test 运行浏览器回归测试
- pnpm previews 生成文档截图和示例导出
- pnpm release:zip 生成可分享的压缩包
- pnpm release:north-xinjiang 生成北疆示例的 HTML 和 ZIP

## 3.0 数据流

`itineraryPlan` 是唯一可变的站点顺序。兼容字段 `itinerary` 在保存时从它派生。`route-planner.js` 记录每次实际停留在路径中的索引，以区分重复中转。`schedule.js` 将每个路段归入一天，生成日程、时间冲突和地图线段。`history.js` 管理会话撤销。`atlas.js` 由构建脚本嵌入页面闭包，管理工作区、缓存、方案和导出。

| 模块 | 责任 |
| --- | --- |
| `state.js`、`storage.js`、`history.js` | 规范化、迁移与存储。备份格式 v3 与地点迁移版本 2 独立，避免把用户删掉的内置地点重新加入。 |
| `route-planner.js`、`journey.js` | 先排访问顺序，再按实际访问索引拆分来程、住宿和返程。指定分钟按分段比例覆盖。 |
| `schedule.js`、`itinerary.js` | 纯函数计算每日时间线。交互层负责重排、锁定和渲染。跨夜返程可以有零个游玩站。 |
| `routes.js`、`map.js`、`markers.js`、`viewport.js`、`coordinates.js` | 底图、坐标、聚合与镜头。仅驾车路段进入 OSRM，两个并发请求，按有向坐标对缓存。 |
| `places.js`、`details.js`、`editor.js`、`geocoder.js` | 检索、详情、地点维护与地址搜索。 |
| `conditions.js`、`photos.js` | 按点击查询天气或开放时间。本机重编码用户图片，限制单张大小。 |
| `atlas.js`、`workspace.js`、`events.js`、`ui.js`、`init.js` | 工作区联动、主题、隐私、事件绑定与初始化。 |
| `import.js`、`export.js` | 导入导出和交换格式。HTML 快照从初始化前的原始文档生成，默认仅本地模式。 |

`scripts/build.mjs` 内的 `runtime` 明确指定运行顺序。新增模块需登记并重新构建。`styles.css` 为基础，`atlas.css` 控制响应式工作区，`workspace.css` 和 `theme.css` 分别提供行程组件与夜间配色。`scripts/check.mjs` 检查所有源码、脚本和测试的语法。

验证时运行 `pnpm test:v2` 和 `pnpm test:v3`。后者用浏览器拦截已知服务，断言本地模式没有发出额外请求。联网回归和真实服务可用性要单独复核。
