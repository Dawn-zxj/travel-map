# 发布前检查

- 修改示例数据包或新建数据包后，运行 pnpm check、pnpm build 和 pnpm test。
- 检查 trip.json 中的标题、日期、地区顺序、默认起终点和存储键。
- 检查 places.json 中的坐标、地点名称和地区字段。
- 检查 images.json 中每张图片的路径、作者、许可和来源。
- 如果配置了 offlineBase，检查底图文件路径、地理范围、来源和许可说明。
- 确认图片来源页面允许按原许可在项目中再发布，并保留要求的署名。
- 确认数据包使用的地图瓦片、搜索链接和 OSRM 服务依赖已经在项目说明中披露，并保留对应署名。
- 确认国外地区使用 WGS84 配置，只有地图服务明确要求时才使用 GCJ-02。
- 不要提交 node_modules、dist、work、_research、本地导出文件或发布压缩包。
- 代码使用根目录的 MIT License。图片和在线地图服务的许可应单独遵守。
- 发布示例时运行 pnpm release:zip，并把 release 目录中的 HTML 和 ZIP 上传到 GitHub Release。

## 3.0

- 运行 `pnpm build:starter`、`pnpm test:v2`、`pnpm test:v3`。核对深色详情、手机抽屉、锁时冲突、住宿返程、人均费用和 JSON 恢复。
- 检查天气、开放信息的来源、更新时间及服务不可用时的提示。检查精简 HTML 是否仍含不宜公开的地点资料。
- 先构建两个示例，再运行 `pnpm previews`。检查两个 ZIP 的地图、文档相对链接和地区资源。确认不含测试行程或个人导出。
- 仓库推送版本标签后由 GitHub Actions 构建并发布。确认四个附件均能下载，解压并比对其中的 HTML。
