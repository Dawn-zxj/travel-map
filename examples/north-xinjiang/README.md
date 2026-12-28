# 北疆大环线 · 旅行地图

[English version](README.en.md)

这个数据包沿用 [travel-map](https://github.com/Dawn-zxj/travel-map) 的交互与路线规划器，为北疆制作一份可直接双击打开的单文件离线旅行地图。

## 内容

- **40 个地点**：乌鲁木齐、油城峡谷、阿勒泰、赛湖伊犁、独库公路，以及可选的库车南延。
- **两条经典线**：阿勒泰线（约 7–8 天）与伊犁 + 独库线（约 8–9 天），合起来可组成 15–18 天环线。
- **46 张图片**：45 张来自 Wikimedia Commons 的自由许可照片（内嵌于 HTML），1 张为独山子大峡谷原创手绘示意。
- **15 段建议路线**：由 OSRM 匹配的真实公路几何，随 HTML 内嵌，断网也能查看建议环线。
- **自制离线底图**：基于 Natural Earth 公有领域地形数据重新投影、调色与标注，内嵌为 WebP。
- **可编辑行程**：筛选、加入行程、自动排序、在线 OSRM 路网匹配/离线直线回退、地点增删改、JSON/GeoJSON/KML/GPX 导入导出、CSV 导出。
- **新版交互**：侧边栏可收起，桌面端景点详情移到地图右侧，行程可按天安排并检查每天时长，编辑器可通过地理编码搜索地点。

## 构建

在仓库根目录执行：

```sh
node scripts/validate-data.mjs examples/north-xinjiang/trip.json
node scripts/build.mjs dist/beijiang-travel-map.html examples/north-xinjiang/trip.json
```

构建结果是一个自包含 HTML。首次打开、地点详情、照片、建议路线和内嵌底图可离线使用；切换“路网 / 卫星”在线底图或生成新的自选公路路线时需要联网。

## 数据说明

- 地点坐标以 OSM/Nominatim 等公开地理数据为主要依据，保存为 WGS84；页面的在线高德底图使用 GCJ-02 显示坐标，地点文件和导出文件仍保持 WGS84。数据用于旅行规划，不用于测绘或导航。
- 景区开放、区间车、独库公路/伊昭公路通车、边防证与预约政策会变化，出发前以官方最新公告、交管路况和导航为准。
- 部分小地点使用了同区域照片，图注标注“示意”；独山子大峡谷为原创插图。完整作者、许可和原始页面见 [北疆图片来源与许可](../../docs/图片来源与许可-北疆.md)。
- 手绘底图参考 Natural Earth 与 OpenStreetMap 数据，路线参考 OSRM；其余框架与交互来自 travel-map（MIT License）。

## 目录

```text
examples/north-xinjiang/
  trip.json
  places.json
  routes.json
  images.json
  assets/
    offline-map.webp
    images/*.webp
```

修改地点资料时，保留 `id` 与 `images.json` 的对应关系即可。新增地点若有照片，将图片放在 `assets/images/` 并在 `images.json` 登记；`src` 相对于 `assets/`。

新增地区或补充地点时，参考 [景点调研与图片资源指引](../../docs/景点调研与图片资源指引.md) 统一整理来源、坐标和图片许可。

## 用 3.0 试排行程

选点后打开「行程」，在「交通与费用」填写交通方式、在途分钟和住宿，在「预算与返程」设置全员预算和返程。换版本前请先导出 JSON。[查看操作示例](../../docs/使用说明.md)
