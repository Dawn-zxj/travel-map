# 项目结构与扩展方式

## 构建流程

scripts/build.mjs 读取页面模板、样式、应用逻辑、路线规划器和旅行数据包。构建时会把这些内容与 Leaflet、MarkerCluster 一起内嵌到单文件 HTML。构建前会由 scripts/trip-data.mjs 校验数据包。

默认构建使用 examples/tibet-2027/trip.json。也可以把其他旅行数据包的 trip.json 作为第二个参数。examples/starter 提供了不绑定地区的最小模板。

~~~sh
node scripts/build.mjs dist/other-trip.html path/to/trip.json
~~~

数据包目录至少包含 trip.json 和 places.json。routes.json、images.json 和 assets/ 可以省略，构建器会分别使用空路线、空图片清单和图片占位。目录结构也可以在 trip.json 中设置 dataDir、assetDir 或 files。

## 数据职责

- trip.json 保存标题、日期、默认起终点、地区顺序、地图视野、聚合规则、中转规则、图例和帮助文案。
- places.json 保存地点名称、地区、WGS84 坐标、类型、优先级、建议停留时间和备注。
- routes.json 保存页面初始显示的固定路线。
- images.json 以地点 ID 为键保存图片路径、图注、署名、许可和来源。
- assets/ 保存构建时内嵌的图片文件。

新增地点时只需在 places.json 增加记录，并按需在 images.json 增加图片。新增交通节点时把 category 设为 hub，它会自动进入起点和终点候选列表。需要改变路线顺序或合并方式时，在 trip.json 调整 planner，不需要修改 route-planner.js。scripts/validate-data.mjs 可以在构建前检查引用和文件路径。

## 路线规划

src/route-planner.js 不包含特定地区名称。它接收地点、选中的地点 ID、起点、终点和旅行配置，返回路线节点、景点顺序和聚合分组。页面通过 TravelMapRoutePlanner 使用它，并保留 TibetRoutePlanner 作为旧数据包的兼容别名。

通用配置支持以下内容。

- clusterRules 设置锚点和聚合半径
- areaProfiles 设置进入锚点、沿途节点、离开节点和返回节点
- areaOrder 与 startAreaOrders 设置跨地区访问顺序
- endpointOrder 设置起终点候选排序

规划器只负责生成路线节点。在线道路几何和里程匹配由 src/app.js 调用 OSRM 完成，服务失败时保留直线示意。

## 页面状态

页面主体逻辑位于 src/app.js，样式位于 src/styles.css。浏览器本地存储键来自 trip.json 的 storageKey。修改状态结构时需要保留旧数据迁移。

地点坐标和导出数据使用 WGS84。绘制到高德地图时才转换为 GCJ-02。

## 验证

- pnpm check 检查主要脚本语法
- pnpm test 运行浏览器回归测试
- pnpm previews 生成文档截图和示例导出
- pnpm release:zip 生成可分享的压缩包

