# 发布前检查

- 修改示例数据包或新建数据包后，运行 pnpm check、pnpm build 和 pnpm test。
- 检查 trip.json 中的标题、日期、地区顺序、默认起终点和存储键。
- 检查 places.json 中的坐标、地点名称和地区字段。
- 检查 images.json 中每张图片的路径、作者、许可和来源。
- 确认图片来源页面允许按原许可在项目中再发布，并保留要求的署名。
- 确认页面对高德地图瓦片和 OSRM 服务的依赖已经在项目说明中披露。
- 不要提交 node_modules、dist、work、_research、本地导出文件或发布压缩包。
- 代码使用根目录的 MIT License。图片和在线地图服务的许可应单独遵守。
- 发布示例时运行 pnpm release:zip，并把 release 目录中的 HTML 和 ZIP 上传到 GitHub Release。

