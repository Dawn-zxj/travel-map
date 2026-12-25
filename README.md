# 可扩展旅行地图

[![Build map](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml/badge.svg)](https://github.com/Dawn-zxj/travel-map/actions/workflows/build.yml)

这是一个配置驱动的旅行地图框架。地点、日期、图片、起点、终点、区域顺序和路线规则都放在旅行数据包中，页面逻辑可以复用到不同地区和不同类型的旅行项目。

## 直接试用西藏示例

西藏数据保留为完整示例，适合先打开成品了解交互，再查看数据包如何组织。

- [下载可直接打开的西藏地图 HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html)
- [下载西藏地图和说明压缩包](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip)
- [查看西藏示例数据包](examples/tibet-2027/)

HTML 文件打开后可以离线浏览地点、图片、筛选结果和已保存的编辑。地图底图和在线道路路线需要联网。

## 三步制作自己的地图

先复制最小模板，再修改数据，最后构建单文件页面。

```sh
Copy-Item -Recurse examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

macOS 或 Linux 可以使用下面的复制命令。

```sh
cp -R examples/starter trips/my-trip
node scripts/validate-data.mjs trips/my-trip/trip.json
node scripts/build.mjs dist/my-trip.html trips/my-trip/trip.json
```

构建结果是一个可以直接发送给他人的 HTML 文件。构建脚本会把页面代码、Leaflet、地点数据和图片全部内嵌进去。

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

`places.json` 保存地点。每个地点至少需要 `id`、`name`、`area`、`lat` 和 `lng`。把交通节点的 `category` 设为 `hub` 后，它会出现在起点和终点候选列表中。

`images.json` 以地点 id 为键保存图片路径、图注、作者、许可和原始页面。图片文件相对于数据包的 `assets` 目录填写。没有图片的地点可以省略该文件中的条目。

`routes.json` 可以为空数组。自选行程会根据地点和规划规则生成路线，在线时尝试调用公开 OSRM 服务匹配道路几何。

更多字段说明和路线规则示例见 [数据格式](docs/数据格式.md)。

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

`pnpm validate` 会检查默认示例。检查其他数据包时运行 `node scripts/validate-data.mjs path/to/trip.json`。它会检查地点 id、坐标、配置引用和图片文件，减少交给其他 agent 后才发现路径错误的情况。

## 交互能力

- 按地区、类型、优先级和关键词筛选地点
- 只显示我的行程
- 隐藏地点并随时恢复
- 添加、编辑和拖动地点
- 设置起点和终点并生成行程路线
- 将相近地点合并为路线计算节点，同时保留每个景点
- 在线时绘制沿公路路线，服务不可用时保留直线示意
- 导入和导出 JSON、GeoJSON、KML、GPX 和 CSV
- 桌面端和手机端布局

## 项目结构

```text
src/
  app.js                 页面交互和状态管理
  route-planner.js       配置驱动的通用路线规划器
  styles.css             页面样式
  template.html          单文件页面模板
examples/
  starter/               可复制的最小模板
  tibet-2027/            完整的西藏示例数据包
scripts/
  build.mjs              构建单文件 HTML
  trip-data.mjs          数据包加载和校验
  validate-data.mjs      数据包校验命令
  generate-previews.mjs  生成预览和示例导出
  package-release.py     打包可下载的示例
tests/                   回归测试
docs/                    使用说明、架构、数据格式和图片许可
```

## 在线服务和许可

页面使用高德地图瓦片，并在地图控件中保留高德署名。自选驾车路线通过公开 OSRM 服务匹配。使用这些服务时请遵守相应服务条款。

代码使用 MIT License。示例图片的作者、许可和原始页面记录在 [图片来源与许可](docs/图片来源与许可.md)。图片和在线地图服务的许可独立于代码许可。
