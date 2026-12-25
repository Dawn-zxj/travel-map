# 可扩展旅行地图

一个把地点数据、图片和页面逻辑打包成单文件 HTML 的旅行地图工具。它适合规划不同地区、景点、出发地、起点、终点和日期的行程，也支持在浏览器中继续编辑和导出。

## 功能

- 按地区、类型、优先级和关键词筛选地点
- 只显示我的行程，或隐藏地点后随时恢复
- 在地图上添加、编辑、拖动和导出地点
- 设置起点和终点，按区域与附近地点组织行程
- 将相近地点合并为路线计算节点，保留每个景点的清单
- 在线时调用 OSRM 绘制沿道路路线，服务不可用时保留直线示意
- 图片、样式、脚本和数据在构建时内嵌到单文件 HTML
- 支持桌面端和手机端

![地图界面预览](docs/images/preview.png)

## 快速开始

需要 Node.js 20 或更新版本，以及 pnpm。

~~~sh
pnpm install
pnpm build
~~~

构建结果是 dist/index.html，可以直接用浏览器打开。地点、图片和行程编辑在离线时仍可使用，地图底图和在线道路路线需要联网。

当前默认构建使用 examples/tibet-2027/ 里的示例数据。这个目录只是演示数据，可以复制成自己的旅行数据目录。

## 使用自己的旅行数据

每个旅行数据目录包含下面的文件。

~~~text
my-trip/
  trip.json
  places.json
  routes.json
  images.json
  assets/
    images/
~~~

其中 places.json 保存地点，trip.json 保存标题、日期、地图视野和路线规划规则，routes.json 保存打开页面时显示的固定路线，images.json 保存图片路径和署名信息。图片文件放在 assets/ 目录下，images.json 中的 src 相对于该目录填写。

复制示例目录后修改数据，再构建新的单文件地图。

~~~sh
node scripts/build.mjs dist/my-trip.html my-trip/trip.json
~~~

trip.json 可以配置以下路线规则。

- areaOrder 控制默认地区顺序
- startAreaOrders 根据起点地区调整顺序
- clusterRules 设置区域聚合锚点、半径和显示名称
- areaProfiles 设置进入点、离开点、沿途节点和返回点
- endpointOrder 控制起点和终点候选顺序

没有专属配置的地区会使用通用规划逻辑。将交通节点的 category 设为 hub 后，它会自动进入起点和终点候选列表。

地点至少需要提供 id、name、area、lat 和 lng。坐标以 WGS84 保存。地点也可以在页面中编辑，或通过 JSON、GeoJSON、KML 和 GPX 导入。

## 检查和测试

~~~sh
pnpm check
pnpm build
pnpm test
~~~

pnpm previews 会生成 README 和文档使用的界面截图以及示例导出文件。pnpm release:zip 会生成可直接分享的压缩包。

## 项目结构

~~~text
src/
  app.js                 页面交互和状态管理
  route-planner.js       配置驱动的通用路线规划
  styles.css             页面样式
  template.html          单文件页面模板
examples/
  tibet-2027/            一个可替换的示例数据包
    trip.json
    places.json
    routes.json
    images.json
    assets/images/
scripts/
  build.mjs              构建单文件 HTML
  browser.mjs            浏览器启动辅助
  generate-previews.mjs  生成预览和示例导出
  package-release.py     打包可打开的发布文件
tests/                   回归测试
docs/                    使用说明、架构、图片许可和发布清单
~~~

## 在线服务和图片许可

页面使用高德地图瓦片，并在地图控件中保留高德署名。自选驾车路线通过公开 OSRM 服务匹配。使用这些服务时请遵守相应服务条款。

示例图片的作者、许可和原始页面记录在 docs/图片来源与许可.md。替换图片时请同步更新 images.json 中的署名、许可和来源。代码许可证尚未选择，GitHub 上公开可见不代表自动获得代码复用许可。

