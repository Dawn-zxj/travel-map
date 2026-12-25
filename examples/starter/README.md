# 可复制的最小旅行地图模板

这是一个不绑定具体地区的最小数据包。复制整个 `starter` 目录，修改 `trip.json` 和 `places.json`，就可以开始制作自己的地图。

```sh
node scripts/validate-data.mjs examples/starter/trip.json
node scripts/build.mjs dist/my-trip.html examples/starter/trip.json
```

模板没有内嵌图片和固定路线。需要图片时，在 `images.json` 中按地点 id 增加条目，并把文件放入 `assets/images/`。需要打开页面时显示的固定路线时，再在 `routes.json` 中增加路线记录。
