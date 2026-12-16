# 0212 发布按推送触发、认同一棵源码树的 ci；镜像在原生 runner 上分架构构建

状态：已采纳

## 背景

2026-12-16 发布 #122（ADR 0211）时，从合并到镜像与 chart 可用的耗时是：

| 阶段 | 耗时 | 原因 |
|---|---|---|
| 合并后 main 上的 ci | 9 分 36 秒 | 发布门禁要求本提交的 push ci 成功；而合并前 PR 上的 ci 已经检查过同一棵源码树 |
| 等待发布触发 | 0 到数小时 | 发布只按 `*/30` 定时触发，GitHub 的定时任务实际几小时才运行一次（当天 01:59、05:31、08:08），这次是手动触发的 |
| release | 19 分 05 秒 | 中心镜像在一台 amd64 runner 上用 QEMU 同时构建两个架构，构建步骤 15 分 38 秒；同一个 Dockerfile 只构建 amd64 时 2 分 23 秒 |

PR 上的 ci 本身是 10 分钟，关键路径是 `ts` 任务的测试（`pnpm test` 395 秒，其中 `apps/srenautix` 214 秒、`packages/packs-sdk` 119 秒）与 `go` 任务（vet 与生成检查 72 秒、测试 285 秒）。

## 决定

### 1. main 上的每次推送触发发布

`release.yml` 去掉定时触发，改为 main 推送、`v*` tag 与手动触发。并发组不变：同一 ref 只保留一个排队中的运行，连续推送时只发布最新的提交，与原来定时发布取最新提交的效果相同。

### 2. 门禁认同一棵源码树上成功的 ci

ci 的 `detect` 任务把本次检查的源码树哈希（`git rev-parse HEAD^{tree}`）记成制品 `ci-tree-<树哈希>`，保留 14 天。PR 上的 ci 检出的是与 main 合并后的提交，记下的就是合并后的树。

release 的门禁按树查找：制品属于本仓库分支上的运行（`head_repository_id == repository_id`，不认 fork 的 PR）、运行的工作流是 `.github/workflows/ci.yml`、已经成功完成。找到即通过。合并前 PR 与 main 同步（或合并时 main 没有变化）时，合并提交的树与 PR 上检查的树相同，发布不再等 main 上的 ci。

找不到时等待本提交在 main 上的 ci（它完成后同样会记下这棵树），最多 40 分钟。ci 失败、取消或超时时，main 推送跳过，手动触发与 tag 运行失败；`force` 照旧可以越过。

树哈希覆盖仓库中的全部文件，包括 ci 工作流本身，所以同一棵树上的 ci 与 main 上的 ci 运行的是同一套检查。ci 没有按路径跳过的任务，PR 与 main 上运行的任务相同。

### 3. 镜像在原生 runner 上分架构构建

`image.yml` 拆成两个任务：

- `build`：amd64 在 `ubuntu-24.04`、arm64 在 `ubuntu-24.04-arm`（公开仓库免费）上构建，不再安装 QEMU；各自按 digest 推送（`push-by-digest`），不打标签。amd64 的构建缓存与 ci 的镜像构建检查共用同一个 scope，PR 上已经构建过的同一棵树几乎全部命中；arm64 用单独的 scope。
- `merge`：用 `docker buildx imagetools create` 把两个 digest 合成多架构 index 并打标签，确认 index 里恰好是 linux/amd64 与 linux/arm64，然后生成 SBOM、签名、证明与构建溯源，步骤与原来相同。

签名仍在 `image.yml` 中完成，证书主体不变（`.github/workflows/image.yml@<ref>`），部署侧的校验不需要改。构建可复现，同一棵树的两个架构得到同一组 digest，合成的 index 也相同。取代 ADR 0061 第 3 条中 Node 镜像在 QEMU 中构建 arm64 的做法；两个镜像仍然都提供 linux/amd64 与 linux/arm64。

### 4. ci 的测试并行

- `ts-test` 分三片：`apps/srenautix` 用 vitest 的 `--shard=1/2`、`--shard=2/2` 按文件分两片，其余包一片；lint、契约检查与类型检查在 `ts-checks`。两者共用组合 action `.github/actions/ts-env`（工具链、依赖，可选的测试二进制、envtest 与测试后端缓存）。
- Go 的 gofmt、vet 与生成检查移到 `go-checks`，测试在 `go-test`（新的 make 目标 `go-unit`；`make go-test` 仍然依次执行三者）。Go 测试的耗时取决于最慢的两个包（`test/invariants` 241 秒、`internal/spoke/gateway/engine` 223 秒），按包再拆分缩短不了，没有拆。
- 分支保护要求的检查名 `ts` 与 `go` 不变，它们成为汇总任务：并行任务都成功时才成功。
- action 固定检查同时检查 `.github/actions` 下的组合 action。

## 考虑过的方案

| 方案 | 不采用的原因 |
|---|---|
| 只构建 amd64 | CCHP 的节点都是 amd64，但已发布镜像与离线包不再支持 arm64，与 DESIGN §16.5 和 ADR 0061 的多架构要求冲突；原生 arm64 runner 免费，分架构构建后 arm64 与 amd64 并行 |
| 用 `docker/github-builder` 的可复用工作流分架构构建 | 签名在它的工作流中完成，证书主体变成外部工作流，部署侧按 `image.yml` 校验签名的规则要改 |
| 发布按 ci 的 `workflow_run` 触发 | 运行的 `GITHUB_SHA` 是 main 的最新提交而不是 ci 检查的提交，镜像标签、`REVISION`、chart 注解都要改成显式传入的提交；按推送触发再在门禁中等待更简单 |
| 发布复用 ci 构建的镜像，不再构建 | ci 只构建 amd64 且不推送；让 PR 上的 ci 推送镜像需要写包权限，fork 的 PR 拿不到，也会在镜像仓库留下大量未发布的镜像 |
| 按包拆分 Go 测试 | 最慢的两个包各 4 分钟左右，已经在同一任务中并行运行 |

## 结果

- 合并前与 main 同步的 PR，合并后发布直接开始，不等 main 上的 ci；中心镜像的关键路径预计为 amd64 或 arm64 中较慢的一个（约 3 到 5 分钟），加上合成、签名与 chart 约 2 分钟。
- 合并前没有与 main 同步时，发布在 main 上的 ci 完成后自动开始，不再依赖定时任务。
- PR 上 ci 的关键路径预计由 10 分钟缩短到 6 到 7 分钟（`e2e`、`install-e2e` 与 `go-test`），`ts` 的测试约 4 分钟。
- 以上耗时是按本次测量的分项估算，以合并后第一次发布的实测为准。arm64 的构建缓存第一次是冷的。
