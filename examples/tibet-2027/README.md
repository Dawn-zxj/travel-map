# 西藏旅行地图示例

[English version](README.en.md)

这是一份完整的示例数据包，展示了如何把 agent 调查得到的地区、景点、图片和路线整理成可操作的地图。

![西藏示例地图](../../docs/images/preview.png)

## 直接打开成品

- [下载单文件 HTML](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.html)
- [下载包含数据和图片的 ZIP](https://github.com/Dawn-zxj/travel-map/releases/latest/download/tibet-trip-map-2027.zip)

## 数据包内容

- `trip.json` 保存标题、日期、默认起点和终点、区域顺序、聚合规则和路线规划规则
- `places.json` 保存 66 个地点的名称、区域、坐标、类型、优先级和备注
- `routes.json` 保存页面打开时显示的固定路线
- `images.json` 保存图片清单、图注、作者、许可和原始页面
- `assets/offline-map.webp` 是内嵌的 NASA Blue Marble 地形影像
- `assets/images/` 保存构建时内嵌的 WebP 图片

这个示例使用高德地图和 GCJ-02 显示坐标。地点文件和导出文件仍使用 WGS84。要制作国外地区，建议从 `examples/starter` 开始，或复制本目录后按 [复刻西藏示例](../../docs/复刻西藏示例.md) 替换地图服务和旅行数据。

页面支持收起侧边栏，桌面端点击景点后会在地图右侧打开详细介绍，手机端使用底部抽屉。我的行程支持按天安排、时间可行性提示、跨天拖动、住宿建议和按天路线颜色。编辑器也可以通过 `trip.json` 中的 `map.geocoder` 搜索景点或城市并直接加入地图。

打开成品后默认使用内嵌的“离线”底图。它可以在没有网络时查看西藏区域、地点分布和固定建议路线。在线路网、卫星图和新生成的自选沿公路路线需要联网，在线底图加载失败时页面会自动切回离线底图。

从项目根目录重新构建这个示例：

```sh
pnpm build
```

查看图片许可记录：

```text
docs/图片来源与许可.md
```

新增地区时可以参考 [景点调研与图片资源指引](../../docs/景点调研与图片资源指引.md)，其中包含 agent 的景点搜索、来源核验和图片资源整理模板。

这个目录适合用来理解完整项目，也可以复制后改成其他地区的旅行地图。制作新地图时，建议从 `examples/starter` 开始。

## 用 3.0 试排行程

选点后打开「行程」，在「交通与费用」填写交通方式、在途分钟和住宿，在「预算与返程」设置全员预算和返程。换版本前请先导出 JSON。[查看操作示例](../../docs/使用说明.md)
