# 可扩展旅行地图

[English README](README.en.md) · [英文使用指南](docs/user-guide.en.md) · [当前版本 v2.0.0](https://github.com/Dawn-zxj/travel-map/releases/tag/v2.0.0)

[![Build map](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml/badge.svg)](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml)
[![Latest release](https://badgen.net/github/release/Dawn-zxj/travel-map?label=Latest%20release)](https://github.com/Dawn-zxj/travel-map/releases/latest)

## 2.0 版

用「探索」选择景点，在「行程」中边看地图边调整每天的安排，用「预览」查看完整路线。手机上可以拖动底栏切换面板高度。需要比较多个方案时，打开行程页的「方案比较」，保存每个版本的站数、里程、驾驶时间和需要复核的天数。

[下载西藏地图](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html) · [下载北疆地图](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.html) · [新版操作指南](docs/使用说明.md)

## 这份项目可以直接做什么

它把 agent 调查得到的景点、坐标、图片和交通资料变成一张可以筛选、取舍和排路线的旅行地图。

- **找景点并比较**：按地区、类型、优先级和关键词筛选，点开右侧详情栏查看图片、看点、路线提示和来源。
- **做选择**：加入想去的景点，隐藏暂时不考虑的景点，随时只显示当前行程。
- **排每天的行程**：自动按天安排，编辑开始时间和停留时间，拖动地点跨天，检查每天是否超时。
- **生成真实路线**：在线时沿公路绘制路线，计算时保留每个停留点，路线可按规划需要重复经过城市。
- **继续扩展地区**：复制 starter 或西藏示例，用其他地区、起点、终点、日期和景点替换数据包。
- **让 agent 按统一格式工作**：使用[景点调研与图片资源指引](docs/景点调研与图片资源指引.md)搜集地点和可再发布图片。

想先体验，可以直接查看下面的完整西藏示例。

这个项目起于一个实际的旅行规划问题。准备去西藏时，我让 agent 调查地区、景点、交通和注意事项，得到的表格信息很丰富，却很难直观看出地点之间的空间关系，也不容易比较哪些景点应该保留、哪些可以放弃，更难把取舍结果安排成一条顺路的行程。

旅行地图把 agent 的调查结果放回地图上。你可以看到景点在哪里，按地区筛选，先加入想去的地点，再隐藏暂时不考虑的地点，最后设置起点和终点生成路线。地图让“查资料、做取舍、排路线”连成一个可操作的过程。

项目本身采用配置驱动的结构。换成其他地区、其他出发地、日期和景点时，主要修改旅行数据包，页面交互和路线规划代码可以继续复用。它也适合让其他 agent 根据一份调查结果快速生成自己的旅行地图。

## 西藏示例

西藏版本是一份完整、可直接尝试的示例，包含 66 个地点、路线数据、图片、图片来源和行程规划规则。

<p>
  <a href="https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html"><strong>下载可直接打开的西藏地图 HTML</strong></a>
  ·
  <a href="https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip"><strong>下载完整示例 ZIP</strong></a>
  ·
  <a href="examples/tibet-2027/"><strong>查看示例数据</strong></a>
</p>

HTML 文件下载后可以直接双击打开。地点、图片、筛选、编辑、行程整理和导入导出可以离线使用。西藏和北疆示例内嵌了区域级“离线”底图，西藏示例使用 NASA Blue Marble 地形影像，断网时会自动切换到它；在线路网、卫星图和新生成的沿公路路线仍需要联网。

## 再看北疆示例

北疆示例展示了同一套框架在大范围自驾环线中的用法，包含乌鲁木齐、阿勒泰、赛湖伊犁、独库公路和库车南延等 40 个地点。它也展示了建议环线图例、区域路线配色和季节性道路提示。

<p>
  <a href="https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.html"><strong>下载可直接打开的北疆地图 HTML</strong></a>
  ·
  <a href="https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.zip"><strong>下载完整北疆示例 ZIP</strong></a>
  ·
  <a href="examples/north-xinjiang/"><strong>查看北疆示例数据</strong></a>
</p>

![北疆示例地图](docs/images/preview-north-xinjiang.png)

北疆地图打开后可以先使用“离线”底图查看整体路线。在线瓦片加载失败或网络断开时，两个示例都会切回内嵌底图。这类底图用于查看地点分布和固定建议路线，清晰度低于在线地图，也不替代实时导航。切换在线底图或重新生成沿公路路线时，需要联网。

### 地图总览

![西藏示例地图总览](docs/images/preview.png)

### 选点后生成路线

| 行程面板 | 沿公路路线 | 手机端 |
|---|---|---|
| ![行程面板](docs/images/preview-route.png) | ![沿公路路线](docs/images/preview-route-map.png) | ![手机端](docs/images/preview-mobile.png) |

## 其他地区怎么开始

复制最小模板，修改地点数据，构建一份新的单文件地图。

### Windows PowerShell

```powershell
New-Item -ItemType Directory -Force trips | Out-Null
Copy-Item -Recurse examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

### macOS 或 Linux

```sh
mkdir -p trips
cp -R examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

构建结果是一个可以直接发送给他人的 HTML 文件。页面代码、Leaflet、地点数据和图片都会内嵌到文件中。

## 复刻西藏版的排版、UI 和交互

如果希望让新的地区也拥有西藏示例的页面结构，可以直接复制 `examples/tibet-2027` 作为数据包，再替换其中的旅行内容。页面的可收起侧栏、搜索框、地区和类型筛选、地点卡片、地图图钉、右侧详情栏、我的行程、隐藏地点、路线面板、导入导出和帮助弹窗都由 `src/` 的共享模板、样式和交互模块提供。

复制数据包后，通常只需要修改下面几类内容：

- `trip.json` 控制标题、日期、路线副标题、默认起点和终点、地图底图、帮助文案、区域顺序、聚合半径和路线规则。
- `places.json` 控制地点、区域、类型、优先级、坐标、停留时间、说明和路线提示。
- `images.json` 与 `assets/` 控制地点图片、图注、作者、许可和来源。
- `routes.json` 控制打开页面时显示的固定参考路线，可以保留为空数组。
- `offlineBase`（可选）将一张允许再发布的真实地图图片嵌入成品 HTML。为新地区查找带地理范围的地形图或卫星地图图片，裁切后核对图钉位置。可参考 [离线底图配置步骤](docs/复刻西藏示例.md#离线底图)。

字段和复制步骤见 [复刻西藏示例](docs/复刻西藏示例.md)。只改数据包就可以复用西藏版交互，只有想改变所有旅行地图的页面结构或视觉风格时才需要编辑 `src/template.html` 和 `src/styles.css`。

## 数据包结构

```text
my-trip/
  trip.json
  places.json
  routes.json       可选，打开页面时显示的固定路线
  images.json       可选，地点图片和署名信息
  assets/
    images/
```

`trip.json` 保存标题、日期、地图视野、默认起点和终点、区域顺序、聚合规则以及路线规划规则。

其中 `map` 是地区适配的入口。starter 默认使用全球可用的 OpenStreetMap 道路图和 Esri World Imagery 卫星图，坐标按 WGS84 处理。西藏示例显式使用高德底图和 GCJ-02 显示坐标。其他地区可以继续使用 starter 的配置，也可以在 `map.baseLayers` 中换成符合当地许可的瓦片服务。地点文件和导出文件仍统一保存 WGS84 坐标。

`places.json` 保存地点。每个地点至少需要 `id`、`name`、`area`、`lat` 和 `lng`。把交通节点的 `category` 设为 `hub` 后，它会出现在起点和终点候选列表中。适合过夜的景点可设置 `overnightRecommended: true` 和 `overnightNote`，页面会在景点上标注建议住宿，项目不需要单独维护住宿点目录。

`images.json` 以地点 id 为键保存图片路径、图注、作者、许可和原始页面。图片文件相对于数据包的 `assets` 目录填写。没有图片的地点可以省略该文件中的条目。

`routes.json` 可以为空数组。自选行程会根据地点和规划规则生成路线，在线时尝试调用公开 OSRM 服务匹配道路几何。

更多字段说明和路线规则示例见 [数据格式](docs/数据格式.md)。

英文用户可以从 [English README](README.en.md) 开始，数据字段、复刻步骤和 agent 调研流程也提供了 [English data format](docs/data-format.en.md)、[English Tibet recreation guide](docs/recreate-tibet-example.en.md) 与 [English research and image guide](docs/research-and-image-guide.en.md)。

## 常用命令

```sh
pnpm install
pnpm validate
pnpm build
pnpm build:starter
pnpm check
pnpm test
pnpm previews
pnpm release:zip
```

`pnpm build` 默认构建西藏示例。`pnpm build:starter` 构建最小模板。其他数据包可以把 `trip.json` 作为 `scripts/build.mjs` 的第二个参数传入。

北疆示例可以使用 `pnpm validate:north-xinjiang`、`pnpm build:north-xinjiang` 和 `pnpm release:north-xinjiang` 单独校验、构建和打包。

`pnpm validate` 会检查默认示例。检查其他数据包时运行 `node scripts/validate-data.mjs path/to/trip.json`。它会检查地点 id、坐标、配置引用和图片文件，减少 agent 生成数据后才发现路径错误的情况。

### 按天行程和地点搜索

`trip.json` 的 `planner` 可以设置 `tripDays`、`dayStartTime`、`dailyAvailableMin` 和 `defaultStayMin`。打开“我的行程”后可以自动分天，也可以在每日卡片中修改开始时间、停留分钟、备注并拖动地点到其他日期。每一天会显示驾车距离、驾车时间、游玩时间、预计结束时间和可行性提示。`itinerary` 继续保存地点 ID 数组，新增的 `itineraryPlan` 保存每天的详细安排，因此旧备份仍然可以使用。

在 `map.geocoder` 中配置地理编码服务。starter 使用 Nominatim 示例配置，也可以换成 Photon 或高德兼容接口。搜索结果会记录 `coordinateSource`、`geocodedQuery` 和 `geocodedAt`。地理编码需要网络，服务条款、调用限制和署名由使用者负责核对。

## 交互能力

- 按地区、类型、优先级和关键词筛选地点
- 只显示我的行程
- 隐藏地点并随时恢复
- 添加、编辑和拖动地点
- 设置起点和终点并生成行程路线
- 按天查看时间线，编辑开始时间、停留分钟和当天备注
- 自动检查每天的驾车、游玩总时长，并提示超出可用时间的日期
- 拖动地点跨天安排，按天使用不同颜色绘制路线
- 在添加地点时搜索景点、城市或地址，并一键填入或加入地图
- 按地区和距离优化顺序，保留各景点的停留时间、备注与锁定日期
- 在适合过夜的景点上显示住宿建议，减少景点与固定住宿点之间的往返
- 在线时绘制沿公路路线，服务不可用时保留直线示意
- 导入和导出 JSON、GeoJSON、KML、GPX，另可导出 CSV、独立 HTML，或打印行程并另存为 PDF
- 桌面端和手机端布局

## 项目结构

```text
src/
  app.js                 页面交互和状态管理
  atlas.js / atlas.css   视图切换、日程设置、方案比较与分享
  schedule.js            逐段时间、里程、分天和冲突检查
  history.js             会话内的撤销与重做
  route-planner.js       配置驱动的通用路线规划器
  styles.css             页面样式
  template.html          单文件页面模板
examples/
  starter/               可复制的最小模板
  tibet-2027/            完整的西藏示例数据包
  north-xinjiang/        完整的北疆自驾示例数据包
scripts/
  build.mjs              构建单文件 HTML
  trip-data.mjs          数据包加载和校验
  validate-data.mjs      数据包校验命令
  generate-previews.mjs  生成预览和示例导出
  package-release.py     打包可下载的示例
tests/                   回归测试
docs/                    使用说明、架构、数据格式和图片许可
```

调研新地区时，先看[景点调研与图片资源指引](docs/景点调研与图片资源指引.md)，再复制 `examples/starter` 或 `examples/tibet-2027`。

## 在线服务和许可

starter 默认使用 OpenStreetMap 道路图和 Esri World Imagery 卫星图。西藏示例在 `trip.json` 中显式使用高德地图和 GCJ-02 显示坐标，并保留地图署名。自选驾车路线通过公开 OSRM 服务匹配。使用这些服务时请遵守相应服务条款和许可要求。更换地区时请在自己的数据包中核对地图服务的覆盖范围、调用限制、署名和商业使用条款。

代码使用 MIT License。示例图片的作者、许可和原始页面记录在 [图片来源与许可](docs/图片来源与许可.md)。图片和在线地图服务的许可独立于代码许可。
