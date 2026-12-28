# 可复制的最小旅行地图模板

[English version](README.en.md)

这是一个不绑定具体地区的最小数据包。复制整个 `starter` 目录，修改 `trip.json` 和 `places.json`，就可以开始制作自己的地图。

模板默认使用 WGS84 坐标、OpenStreetMap 道路图和 Esri World Imagery 卫星图，适合国外地区或其他没有特殊坐标系要求的地图服务。底图、搜索链接和地图视野都在 `trip.json` 的 `map` 中配置。

```sh
node scripts/validate-data.mjs examples/starter/trip.json
node scripts/build.mjs dist/my-trip.html examples/starter/trip.json
```

模板没有内嵌图片和固定路线。需要图片时，在 `images.json` 中按地点 id 增加条目，并把文件放入 `assets/images/`。需要打开页面时显示的固定路线时，再在 `routes.json` 中增加路线记录。

如果希望保留完整的西藏版排版和交互，请复制 `examples/tibet-2027`，并参考 [复刻西藏示例](../../docs/复刻西藏示例.md) 替换旅行数据。

## 用 3.0 试排行程

选点后打开「行程」，在「交通与费用」填写交通方式、在途分钟和住宿，在「预算与返程」设置全员预算和返程。换版本前请先导出 JSON。[查看操作示例](../../docs/使用说明.md)
