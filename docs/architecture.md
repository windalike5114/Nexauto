# NexAutoParts 代码架构规范（给 AI 编码代理的代码宪法）

> 目的：防止 AI 写代码「打补丁式」——每个功能东一块西一块、无边界、无分层、难以维护。
> 本文档定义**必须遵守的结构、原则、标准**，AI 每次改动都要符合，不符合就重构，不接受补丁。
> 技术栈：Next.js App Router + React + TypeScript（strict）。

---

## 0. 总原则（六条铁律）

1. **分层清晰**：代码按职责分层，不混层。
2. **依赖单向**：内层不依赖外层，只能外层依赖内层。
3. **模块隔离**：模块间通过接口通信，不 import 对方内部实现。
4. **类型严格**：TS strict 全开，用 zod 校验边界数据。
5. **先接口后实现**：新增功能先定义接口/类型，再写实现。
6. **最小改动**：改一个功能不碰无关代码，不顺手重写。

---

## 1. 架构分层（Clean Architecture 简化版，4 层）

```
┌─────────────────────────────────────────────┐
│  interface（web 层）                          │ ← Next.js 页面/API 路由，只做 HTTP 适配
│  app/api/*, app/**/page.tsx                  │   解析请求 → 调用例 → 返回响应
├─────────────────────────────────────────────┤
│  application（应用层）                        │ ← 用例编排（业务逻辑的编排，不写 SQL）
│  use-cases/*.ts                               │   "查找某车型的适配配件" = 一个用例
├─────────────────────────────────────────────┤
│  domain（领域层）★ 不依赖任何框架              │ ← 纯业务：实体、类型、接口（抽象）
│  domain/*/entity.ts, domain/*/repository.ts  │   核心适配关系逻辑在这里
├─────────────────────────────────────────────┤
│  infrastructure（基础设施层）                  │ ← 实现 domain 定义的接口
│  db/*, stripe/*, external-apis/*              │   数据库访问、支付、外部 API
└─────────────────────────────────────────────┘
```

**依赖规则（铁律）**：
```
interface → application → domain ← infrastructure
   │            │            ↑          │
   └────────────┴────────────┘          │
        （都依赖 domain 的抽象）          └── 实现 domain 接口
```

- `domain` **不允许** import React、Next.js、数据库驱动、任何框架。
- `application` 可以 import `domain`，**不允许** import `infrastructure`。
- `infrastructure` **实现** `domain` 定义的接口（依赖倒置）。
- `interface` 可以 import 所有层，负责装配（注入）。

---

## 2. 目录结构（feature-based + 分层）

```
src/
├── app/                          # interface 层（Next.js 路由，薄层）
│   ├── api/
│   │   └── vehicles/
│   │       ├── catalog/route.ts          # 只解析参数、调用例、返回 JSON
│   │       └── applications/route.ts
│   ├── parts/page.tsx
│   ├── products/[id]/page.tsx
│   └── layout.tsx
│
├── domain/                       # 领域层（纯 TS，无框架依赖）
│   ├── vehicle/
│   │   ├── entity.ts             # VehicleApplication 实体 + 类型
│   │   └── repository.ts         # VehicleRepository 接口（抽象）
│   ├── product/
│   │   ├── entity.ts
│   │   └── repository.ts         # ProductRepository 接口
│   └── fitment/                  # ★ 核心领域
│       ├── entity.ts             # 适配关系
│       ├── repository.ts         # FitmentRepository 接口
│       └── rules.ts              # 纯业务规则（如"多底盘配件并集去重"）
│
├── application/                  # 应用层（用例）
│   ├── vehicle/
│   │   ├── get-catalog.ts        # 用例：获取车型目录
│   │   └── find-applications.ts  # 用例：查适配配置
│   └── fitment/
│       └── get-compatible-products.ts  # 用例：车→件
│
├── infrastructure/               # 基础设施层（实现 domain 接口）
│   ├── db/
│   │   ├── client.ts             # 数据库连接
│   │   ├── vehicle-repository.ts # implements VehicleRepository
│   │   └── product-repository.ts
│   ├── stripe/
│   │   └── payment.ts
│   └── ratelimit/
│       └── limiter.ts
│
├── components/                   # UI 组件（纯展示 + 交互，不含业务逻辑）
│   ├── vehicle-finder/           # 车型选择组件
│   └── product-card/
│
├── lib/                          # 通用工具（无业务，无副作用）
│   ├── http.ts                   # 统一 fetch 封装
│   └── logger.ts
│
└── types/                        # 全局共享类型（DTO、zod schema）
    ├── api.ts                    # API 请求/响应类型
    └── schemas.ts                # zod schema
```

**规则**：
- 一个功能（如"车型适配"）的代码分散在 domain/application/infrastructure/interface 四层，**不允许**全塞进一个 page.tsx。
- `components/` 里**不允许** import `infrastructure`（组件拿不到数据库，只能通过 props/API 拿数据）。

---

## 3. 依赖倒置 + 依赖注入（DIP + DI）

### 3.1 依赖倒置：接口定义在 domain，实现在 infrastructure

```ts
// domain/vehicle/repository.ts —— 接口（抽象，domain 层定义）
export interface VehicleRepository {
  getCatalog(): Promise<Catalog>;
  findApplications(query: ApplicationQuery): Promise<VehicleApplication[]>;
}

// domain 层不知道数据库长什么样，只依赖这个接口
```

```ts
// infrastructure/db/vehicle-repository.ts —— 实现（依赖倒置）
import { VehicleRepository } from '@/domain/vehicle/repository';

export class DbVehicleRepository implements VehicleRepository {
  async getCatalog() { /* 查数据库 */ }
  async findApplications(q) { /* 查数据库 */ }
}
```

### 3.2 依赖注入：不 new 具体实现，通过参数/工厂注入

**❌ 反模式（硬编码依赖）**：
```ts
// application/vehicle/find-applications.ts
import { DbVehicleRepository } from '@/infrastructure/db/vehicle-repository';
const repo = new DbVehicleRepository();  // ❌ 用例直接依赖具体实现
```

**✅ 正确（构造注入 / 工厂注入）**：
```ts
// application/vehicle/find-applications.ts —— 用例只依赖接口
import { VehicleRepository } from '@/domain/vehicle/repository';

export function makeFindApplications(repo: VehicleRepository) {
  return async (query: ApplicationQuery) => {
    return repo.findApplications(query);
  };
}
```

```ts
// infrastructure/di/container.ts —— 装配点（唯一 new 的地方）
import { DbVehicleRepository } from '@/infrastructure/db/vehicle-repository';

export const vehicleRepository: VehicleRepository = new DbVehicleRepository();
export const findApplications = makeFindApplications(vehicleRepository);
```

**规则**：`new` 具体实现只出现在 `infrastructure/di/`（装配容器）。业务代码一律通过注入的接口工作。

---

## 4. 模块隔离

### 4.1 模块边界

每个领域模块（vehicle/product/fitment）是独立边界：

```
domain/fitment/  ← 核心模块
  entity.ts       ← 对外暴露的类型
  repository.ts   ← 对外暴露的接口
  index.ts        ← barrel export（只导出想暴露的）
  rules.ts        ← 内部实现，不对外
```

**✅ 模块间通过 index.ts 通信**：
```ts
import { FitmentRepository, CompatibleProduct } from '@/domain/fitment';
```

**❌ 禁止跨模块 import 内部文件**：
```ts
import { someInternal } from '@/domain/fitment/rules';  // ❌ 绕过 barrel
```

### 4.2 模块隔离的收益
- 改 fitment 内部实现，不影响 vehicle 模块。
- 每个模块可独立测试、独立替换（如换数据源只改 infrastructure）。

---

## 5. 类型与校验

### 5.1 TypeScript strict 全开

```json
// tsconfig.json
{ "compilerOptions": { "strict": true, "noUncheckedIndexedAccess": true } }
```
- 禁 `any`（除非有注释说明理由）。
- 禁 `as` 强制断言（用类型守卫）。

### 5.2 边界数据用 zod 校验（API 输入/输出）

```ts
// types/schemas.ts
import { z } from 'zod';

export const ApplicationQuerySchema = z.object({
  makeId: z.string().min(1),
  modelId: z.string().min(1),
  year: z.number().int().min(1970).max(2100),
});

export type ApplicationQuery = z.infer<typeof ApplicationQuerySchema>;
```

**规则**：API route 收到的所有输入（query/body）必须过 zod schema，不过就返回 400，不手写 if 校验。

### 5.3 领域类型 vs DTO 分离

```ts
// domain 实体（业务语义）
interface VehicleApplication {
  id: string;
  seriesCode: string;      // 底盘代号
  engineDisplay: string;   // 友好排量
  bodyStyle: string;
}

// DTO（HTTP 传输，可以扁平化/脱敏）
interface VehicleApplicationDto {
  id: string;
  seriesName: string;      // 序列化后的名字
  engine: string;
}
```

**规则**：domain 实体和 API DTO 分开，序列化逻辑放 interface 层，不污染 domain。

---

## 6. 错误处理

### 6.1 Result 类型（不抛异常控制流程）

```ts
// domain/result.ts
export type Result<T, E = DomainError> =
  | { ok: true; value: T }
  | { ok: false; error: E };
```

```ts
// 用例返回 Result，不 throw
export async function findApplications(q): Promise<Result<VehicleApplication[]>> {
  try {
    const apps = await repo.findApplications(q);
    return { ok: true, value: apps };
  } catch (e) {
    return { ok: false, error: new DomainError('VEHICLE_NOT_FOUND') };
  }
}
```

### 6.2 错误分层
- domain 抛/返回领域错误（业务语义：`VEHICLE_NOT_FOUND`、`INVALID_FITMENT`）。
- infrastructure 抛技术错误（`DB_TIMEOUT`、`RATE_LIMITED`）。
- interface 层把两者映射成 HTTP 状态码（400/404/429/500）。

---

## 7. 测试标准

### 7.1 测试金字塔（重点测 domain，不测 UI 细节）

```
        E2E（少量，关键路径：选车→加购→支付）
       /\
      /  \  集成测试（application + infrastructure，用测试库）
     /    \
    /──────\  单元测试（domain 纯逻辑，最多，快）
```

- **domain 层**：纯函数单测（rules.ts 的"多底盘配件并集去重"必须有单测）。
- **application 层**：用 mock repository 测用例编排。
- **interface 层**：测 API route 的参数校验、错误映射。
- **不测**：UI 组件内部实现（用 E2E 覆盖关键路径即可）。

### 7.2 覆盖率门禁
- domain 层 ≥90%，application 层 ≥70%。

---

## 8. 命名与代码风格

| 项 | 规范 |
|---|---|
| 文件 | kebab-case（`find-applications.ts`） |
| 组件 | PascalCase（`VehicleFinder.tsx`） |
| 函数/变量 | camelCase |
| 类型/接口 | PascalCase |
| 常量 | UPPER_SNAKE_CASE |
| 领域接口 | `XxxRepository`、`XxxService` |
| 用例 | 动词开头（`findXxx`、`getXxx`、`createXxx`） |
| 布尔 | `isXxx`、`hasXxx`、`canXxx` |

- 函数 ≤ 50 行，超了拆。
- 一个文件一个职责。
- 注释解释「为什么」，不解释「是什么」（代码自解释）。

---

## 9. 代码质量门禁（自动，不靠自觉）

```json
// package.json scripts
{
  "lint": "eslint .",
  "format": "prettier --write .",
  "typecheck": "tsc --noEmit",
  "test": "vitest run"
}
```

**提交前必须全绿**（AI 写代码也一样）：
- `typecheck` 无错误
- `lint` 无错误
- `test` 通过
- 不通过就不算完成，不允许"先提交后补"。

---

## 10. 给 AI 的执行规则（每次改动都遵守）

1. **先读后写**：改一个功能前，先读相关 domain/application/infrastructure 的现有代码，不凭空写。
2. **按层实现**：新功能 = domain 类型 → repository 接口 → 用例 → 路由，四层齐备，缺一层不算完成。
3. **先接口后实现**：先写 domain 的 interface，再写 infrastructure 的实现。
4. **最小 diff**：只改目标功能涉及的文件，不顺手"优化"无关代码、不重排 import、不改格式化（除非 lint 要求）。
5. **符合才交付**：每项改动对照本文档，不符合就重构，不接受补丁式代码。
6. **不引入新依赖**：需要新库（如 zod、vitest）先说明理由，经确认再加。
7. **测试同步写**：改 domain 逻辑必须同步写单测，不是写完功能再补测试。

---

## 11. 反例（什么是"打补丁式"，AI 必须避免）

**❌ 补丁式**（全部塞进 API route）：
```ts
// app/api/vehicles/applications/route.ts
export async function GET(req) {
  const { makeId, modelId, year } = req.nextUrl.searchParams;  // 手写解析，无 zod
  const db = new DatabaseClient(process.env.DB_URL);            // ❌ 直接 new，无 DI
  const rows = await db.query('SELECT * FROM applications WHERE ...');  // ❌ SQL 写在接口层
  return Response.json(rows.map(r => ({ ...r, engine: r.engine.split('—')[0] })));  // ❌ 业务逻辑混在接口层
}
```

**✅ 规范式**（四层各司其职）：
```
interface  → zod 校验参数 → 调用注入的用例 → 序列化 DTO 返回
application → 用例编排（调 repository 接口）
domain     → 定义类型、接口、业务规则
infrastructure → 实现 repository（写 SQL）
```

---

## 12. 落地建议（中型规模，不过度设计）

- **四层是底线**，但不强制引入 DDD 的聚合/值对象/事件溯源等重型概念（中型电商用不上）。
- **依赖注入用工厂函数**即可，不上 DI 容器框架（NestJS 那套对 Next.js 是负担）。
- **模块隔离用目录 + barrel export**，不上 monorepo/pnpm workspace（单站用不上）。
- 核心：**domain 不依赖框架 + 依赖单向 + 先接口后实现**，这三点做到，代码就不会乱。

## 13. 全站界面设计与文案

**Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.**

所有页面和组件避免不必要的辅助标签、眉题、重复描述与操作说明。优先通过布局、分组、间距、视觉层次及控件状态表达操作关系。必要的字段名称、操作按钮、业务状态、错误提示和无障碍信息必须保留。后续设计、实现与验收均遵守此规则。
