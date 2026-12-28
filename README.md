# Travel Map · 交互式旅行地图框架

[English](README.en.md) · [使用说明](docs/使用说明.md) · [更新记录](CHANGELOG.md) · [最新版本](https://github.com/Dawn-zxj/travel-map/releases/latest)

[![构建与测试](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml/badge.svg)](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml)

**Travel Map 是一个开源框架，可以为任意目的地生成交互式旅行地图。** 西藏冬游和北疆大环线是用同一套框架制作的两个示例。

框架负责地图交互、行程规划和预算管理。你只需配置目的地、填入地点数据，按需加入照片和推荐路线，就能生成一个可独立打开、编辑和分享的 HTML 文件，无需修改框架代码。

**[制作自己的旅行地图](#制作自己的旅行地图)** · [查看最小模板](https://github.com/Dawn-zxj/travel-map/tree/master/examples/starter) · [下载示例地图](#下载示例地图)

## 下载示例地图

![北疆大环线的深色旅行地图，左侧为地点卡片，右侧按颜色区分建议线路](docs/images/preview-dark.png)

| 示例地图 | 覆盖范围 | 直接打开 | 含资料和图片的压缩包 |
| --- | --- | --- | --- |
| 西藏冬游 | 66 个地点，拉萨、林芝、日喀则等 | [西藏 HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html) | [西藏 ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip) |
| 北疆大环线 | 40 个地点，阿勒泰、伊犁、独库公路等 | [北疆 HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.html) | [北疆 ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/north-xinjiang.zip) |

保存到本机后用 Chrome 或 Edge 打开。手机端请用浏览器打开，聊天软件的文件预览可能无法运行脚本。ZIP 解压后打开根目录里的 HTML 即可。两个示例均内置区域底图、照片和建议线路。

**从 1.x 或 2.x 升级**　先在旧地图导出 JSON，再打开同一地区的新地图，选择「导入 → 替换全部地点」。移动或重命名 HTML 后，浏览器可能无法读取原路径的存档。多个方案请分别载入并导出。

## 从选点到出发

1. **探索**　搜索地名或按地区、类型筛选。点照片看详情，点 ＋ 加入行程。右上角月亮切换深色地图。
2. **行程**　设置起终点、日期和每日可用时间。默认按地理位置推荐顺序，已经订票就勾选「保留当前顺序」。生成后回到行程，点 D1、D2 查看每天路线。
3. **调整**　点击一站的「交通与费用」，选交通方式，填实际耗时、全员费用和住宿。点「预算与返程」查看人均开销。改开始时间或日期会锁定该项，红色提醒表示需要复核。
4. **带走**　点「预览」查看全图。导出 JSON 用于恢复，导出 HTML 交给同行者，或打印成 PDF。

![西藏地图的每日时间线与分色路线](docs/images/preview-route.png)

## 3.0 里可以做什么

| 场景 | 操作 |
| --- | --- |
| 火车进城，第二天自驾 | 逐站选择驾车、步行、骑行、公交或大巴、火车、飞机、轮渡。手填耗时包含换乘。 |
| 住在下一个城镇 | 选「游览后过夜」，指定住宿地点，当晚到酒店的驾车段和次日出发点会一起更新。 |
| 两套路线拿不定主意 | 保存命名方案，对比有安排的天数、里程、在途时间、预算和超时天数。 |
| 到现场才发现时间变了 | 查看近期天气、社区开放时间与景区链接，在编辑器中补充须知和自己的照片。 |
| 网络不稳定或不想联网 | 在「使用说明」开启「仅本地模式」。分享的 HTML 默认启用此模式。 |

**请留意**　驾车实线表示路网匹配，虚线表示估算，其他交通用点线示意。行程没有接入班次、票价、实时路况或酒店库存。社区开放时间无法确认临时闭园。请按实际票务和景区公告调整。

**数据保存在当前浏览器。** 清理浏览器数据或超出存储空间都可能丢失修改。完整分享会带上隐藏地点、自传照片、站点备注和费用。勾选精简选项仍会包含全部地点、坐标、住宿位置和地点描述。[查看隐私与备份说明](docs/使用说明.md)

## 制作自己的旅行地图

从 [源码](https://github.com/Dawn-zxj/travel-map/archive/refs/heads/master.zip) 开始。在仓库根目录使用 Node.js 20+ 和 pnpm 10，执行以下命令。

```sh
pnpm install --frozen-lockfile
pnpm build:starter
```

打开 `dist/starter.html` 查看最小示例。复制 `examples/starter` 为 `examples/my-trip`，先修改 `trip.json` 的 `id`、`storageKey`、标题与视野，再用 WGS84 坐标填写 `places.json`。`routes.json` 保存建议线路，`images.json` 对应 `assets/` 内的图片。

```sh
node scripts/validate-data.mjs examples/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html examples/my-trip/trip.json
```

想让 AI 帮忙制作，可以直接给它这段要求。

> 请参考 docs/复刻西藏示例.md，在 examples 下创建独立的目的地数据包，保留共用界面。按我的出行日期和交通方式调研景点，记录坐标与来源，标注未核实的开放信息。仅使用可再分发的图片并记录授权。完成数据校验、构建和桌面及手机测试，交付单文件 HTML。

| 进一步阅读 | 用途 |
| --- | --- |
| [使用说明](docs/使用说明.md) · [数据格式](docs/数据格式.md) | 操作、备份、字段和接入开放状态 |
| [复刻完整示例](docs/复刻西藏示例.md) · [景点与图片调研](docs/景点调研与图片资源指引.md) | 制作有图、有底图和建议路线的地区包 |
| [架构](docs/architecture.md) · [发布检查](docs/publication-checklist.md) | 修改公共功能、运行测试与打包 |

## 开发与许可

`pnpm build` 生成西藏版 `dist/index.html`，`pnpm build:north-xinjiang` 生成北疆版。`pnpm check` 检查语法，`pnpm test` 运行回归测试，需要本机 Chromium 系浏览器和网络。`pnpm test:v3` 可在依赖安装后离线运行。`pnpm previews` 更新截图。ZIP 打包另需 Python 3。

代码使用 [MIT](LICENSE)。图片和服务各有独立条款，详见[西藏图片来源](docs/图片来源与许可.md)和[北疆图片来源](docs/图片来源与许可-北疆.md)。在线底图、地址搜索、[OSRM](https://project-osrm.org/)、[Open-Meteo](https://open-meteo.com/en/terms) 与 [OpenStreetMap](https://www.openstreetmap.org/copyright) 会接收相应的查询词或坐标。公开服务可能限流，商业使用或批量部署前请核对服务条款并配置适用的服务。
