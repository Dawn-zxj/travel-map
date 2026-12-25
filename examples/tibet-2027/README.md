# 示例数据包

这个目录展示了一个完整的旅行数据包结构。复制目录后，可以替换标题、日期、地点、路线和图片，生成自己的地图。

文件职责如下。

- trip.json 保存页面主题和路线规划规则
- places.json 保存地点和坐标
- routes.json 保存初始显示的固定路线
- images.json 保存图片清单和许可信息
- assets/images/ 保存构建时内嵌的 WebP 图片

从项目根目录构建这个示例：

~~~sh
pnpm build
~~~

构建其他数据包时，把 trip.json 路径传给 scripts/build.mjs。

