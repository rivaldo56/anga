import { calculateOpportunityScore, analysisOutputSchema } from "@/lib/domain/trend-analysis";

export interface MockCookieAdapter {
  get: (name: string) => string | undefined;
  set: (name: string, value: string, options?: Record<string, unknown>) => void;
  remove: (name: string) => void;
}

export interface MockUser {
  id: string;
  email: string;
  user_metadata: Record<string, unknown>;
}

type Row = Record<string, unknown>;

interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

interface MockDatabaseState {
  users: Map<string, MockUser>;
  tables: Record<string, Row[]>;
  storage: Map<string, StoredObject>;
}

const MOCK_USER_COOKIE = "anga-mock-user";

const globalForMock = globalThis as typeof globalThis & {
  __angaMockSupabase?: MockDatabaseState;
};

function getState(): MockDatabaseState {
  if (!globalForMock.__angaMockSupabase) {
    globalForMock.__angaMockSupabase = {
      users: new Map(),
      tables: {
        profiles: [],
        schools: [],
        school_members: [],
        school_assets: [],
        audit_events: [],
        trend_references: [],
        trend_analyses: [],
        content_ideas: [],
        graphic_design_projects: [],
        graphic_design_jobs: [],
        graphic_design_assets: [],
      },
      storage: new Map(),
    };
  }
  return globalForMock.__angaMockSupabase;
}

function getTable(name: string): Row[] {
  const state = getState();
  if (!state.tables[name]) state.tables[name] = [];
  return state.tables[name];
}

function enrichRow(table: string, row: Row, selectClause: string): Row {
  const copy: Row = { ...row };
  if (selectClause.includes("schools(") && typeof row.school_id === "string") {
    const school = getTable("schools").find((item) => item.id === row.school_id) ?? null;
    copy.schools = school ? { id: school.id, name: school.name } : null;
  }
  if (selectClause.includes("trend_analyses(") && table === "trend_references") {
    copy.trend_analyses = getTable("trend_analyses")
      .filter((item) => item.trend_reference_id === row.id)
      .sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  }
  if (selectClause.includes("trend_references(") && table === "trend_analyses") {
    copy.trend_references = getTable("trend_references").find((item) => item.id === row.trend_reference_id) ?? null;
  }
  if (selectClause.includes("profiles(") && typeof row.actor_id === "string") {
    const profile = getTable("profiles").find((item) => item.id === row.actor_id) ?? null;
    copy.profiles = profile ? { email: profile.email, full_name: profile.full_name } : null;
  }
  return copy;
}

interface QueryResult {
  data: unknown;
  error: { code?: string; details?: string; message: string } | null;
  count?: number | null;
}

class MockQueryBuilder implements PromiseLike<QueryResult> {
  private filters: Array<(row: Row) => boolean> = [];
  private orders: Array<{ column: string; ascending: boolean }> = [];
  private maxRows: number | null = null;
  private mode: "select" | "insert" | "update" | "delete" = "select";
  private selectClause = "*";
  private headOnly = false;
  private countExact = false;
  private payload: Row | Row[] | null = null;
  private returnMode: "many" | "single" | "maybeSingle" = "many";

  constructor(private readonly table: string) {}

  select(columns = "*", options?: { count?: string; head?: boolean }) {
    if (this.mode === "select") {
      this.selectClause = columns;
      this.countExact = options?.count === "exact";
      this.headOnly = Boolean(options?.head);
    } else {
      this.selectClause = columns;
    }
    return this;
  }

  insert(values: Row | Row[]) {
    this.mode = "insert";
    this.payload = values;
    return this;
  }

  update(values: Row) {
    this.mode = "update";
    this.payload = values;
    return this;
  }

  delete() {
    this.mode = "delete";
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push((row) => row[column] === value);
    return this;
  }

  is(column: string, value: unknown) {
    this.filters.push((row) => (value === null ? row[column] == null : row[column] === value));
    return this;
  }

  in(column: string, values: unknown[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }

  order(column: string, options?: { ascending?: boolean; referencedTable?: string }) {
    if (!options?.referencedTable) {
      this.orders.push({ column, ascending: options?.ascending ?? true });
    }
    return this;
  }

  limit(count: number, options?: { referencedTable?: string }) {
    if (!options?.referencedTable) {
      this.maxRows = count;
    }
    return this;
  }

  single() {
    this.returnMode = "single";
    return this;
  }

  maybeSingle() {
    this.returnMode = "maybeSingle";
    return this;
  }

  private execute(): QueryResult {
    const rows = getTable(this.table);
    const matches = (row: Row) => this.filters.every((fn) => fn(row));

    if (this.mode === "insert") {
      const items = (Array.isArray(this.payload) ? this.payload : [this.payload ?? {}]).map((item) => ({
        id: item.id ?? crypto.randomUUID(),
        created_at: item.created_at ?? new Date().toISOString(),
        updated_at: item.updated_at ?? new Date().toISOString(),
        ...item,
      }));
      rows.push(...items);
      return this.formatResult(items.map((item) => enrichRow(this.table, item, this.selectClause)));
    }

    if (this.mode === "update") {
      const patch = (this.payload ?? {}) as Row;
      const updated: Row[] = [];
      for (const row of rows) {
        if (matches(row)) {
          Object.assign(row, patch, { updated_at: new Date().toISOString() });
          updated.push(enrichRow(this.table, row, this.selectClause));
        }
      }
      return this.formatResult(updated);
    }

    if (this.mode === "delete") {
      const kept: Row[] = [];
      const removed: Row[] = [];
      for (const row of rows) {
        if (matches(row)) removed.push(row);
        else kept.push(row);
      }
      getState().tables[this.table] = kept;
      return this.formatResult(removed);
    }

    let result = rows.filter(matches).map((row) => enrichRow(this.table, row, this.selectClause));
    for (const { column, ascending } of this.orders) {
      result = [...result].sort((a, b) => {
        const av = String(a[column] ?? "");
        const bv = String(b[column] ?? "");
        return ascending ? av.localeCompare(bv) : bv.localeCompare(av);
      });
    }
    const totalCount = result.length;
    if (this.maxRows !== null) {
      result = result.slice(0, this.maxRows);
    }
    if (this.headOnly) {
      return { data: null, error: null, count: totalCount };
    }
    return this.formatResult(result, this.countExact ? totalCount : null);
  }

  private formatResult(rows: Row[], count: number | null = null): QueryResult {
    if (this.returnMode === "single") {
      if (!rows.length) {
        return { data: null, error: { code: "PGRST116", message: "Row not found" }, count };
      }
      return { data: rows[0], error: null, count };
    }
    if (this.returnMode === "maybeSingle") {
      return { data: rows[0] ?? null, error: null, count };
    }
    return { data: rows, error: null, count };
  }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

function getCurrentUser(cookies: MockCookieAdapter): MockUser | null {
  const id = cookies.get(MOCK_USER_COOKIE);
  if (!id) return null;
  const state = getState();
  const existing = state.users.get(id);
  if (existing) return existing;
  const restored: MockUser = { id, email: "operator@anga.local", user_metadata: { full_name: "Anga Operator" } };
  state.users.set(id, restored);
  return restored;
}

function handleRpc(fnName: string, args: Record<string, unknown>, actorId: string): QueryResult {
  const now = new Date().toISOString();

  if (fnName === "create_school_with_owner") {
    const input = (args.school_input ?? {}) as Row;
    const schools = getTable("schools");
    if (schools.some((item) => item.slug === input.slug)) {
      return { data: null, error: { code: "23505", message: "Slug already exists" } };
    }
    const id = crypto.randomUUID();
    schools.push({
      id,
      status: "active",
      created_at: now,
      updated_at: now,
      ...input,
    });
    getTable("school_members").push({
      id: crypto.randomUUID(),
      school_id: id,
      user_id: actorId,
      role: "owner",
      created_at: now,
    });
    getTable("audit_events").push({
      id: crypto.randomUUID(),
      school_id: id,
      actor_id: actorId,
      action: "school.created",
      entity_type: "school",
      entity_id: id,
      created_at: now,
      metadata: { school_id: id, name: input.name },
    });
    return { data: id, error: null };
  }

  if (fnName === "update_school_dna") {
    const targetId = String(args.target_school_id ?? "");
    const input = (args.school_input ?? {}) as Row;
    const school = getTable("schools").find((item) => item.id === targetId);
    if (!school) return { data: null, error: { code: "PGRST116", message: "School not found" } };
    Object.assign(school, input, { updated_at: now });
    getTable("audit_events").push({
      id: crypto.randomUUID(),
      action: "school.updated",
      created_at: now,
      metadata: { school_id: targetId },
    });
    return { data: null, error: null };
  }

  if (fnName === "delete_school") {
    const targetId = String(args.target_school_id ?? "");
    const state = getState();
    state.tables.schools = getTable("schools").filter((item) => item.id !== targetId);
    state.tables.school_members = getTable("school_members").filter((item) => item.school_id !== targetId);
    state.tables.school_assets = getTable("school_assets").filter((item) => item.school_id !== targetId);
    getTable("audit_events").push({
      id: crypto.randomUUID(),
      action: "school.deleted",
      created_at: now,
      metadata: { school_id: targetId },
    });
    return { data: null, error: null };
  }

  if (fnName === "create_trend_reference") {
    const input = (args.reference_input ?? {}) as Row;
    const id = crypto.randomUUID();
    getTable("trend_references").push({ id, created_at: now, updated_at: now, ...input });
    return { data: id, error: null };
  }

  if (fnName === "start_trend_analysis") {
    const refId = String(args.target_reference_id ?? "");
    const ref = getTable("trend_references").find((item) => item.id === refId);
    if (!ref) return { data: null, error: { code: "PGRST116", message: "Reference not found" } };
    const id = crypto.randomUUID();
    getTable("trend_analyses").push({
      id,
      trend_reference_id: refId,
      school_id: ref.school_id,
      status: "running",
      created_at: now,
      updated_at: now,
    });
    return { data: id, error: null };
  }

  if (fnName === "complete_trend_analysis") {
    const analysisId = String(args.target_analysis_id ?? "");
    const analysis = getTable("trend_analyses").find((item) => item.id === analysisId);
    if (!analysis) return { data: null, error: { code: "PGRST116", message: "Analysis not found" } };
    const parsed = analysisOutputSchema.parse(args.report);
    Object.assign(analysis, {
      status: "completed",
      observed_evidence: parsed.observedEvidence,
      ai_interpretation: parsed.interpretation,
      risks: parsed.risks,
      score_breakdown: parsed.scores,
      opportunity_score: calculateOpportunityScore(parsed.scores),
      provider_name: args.provider_name,
      model_name: args.model_name,
      updated_at: now,
    });
    return { data: null, error: null };
  }

  if (fnName === "fail_trend_analysis") {
    const analysisId = String(args.target_analysis_id ?? "");
    const analysis = getTable("trend_analyses").find((item) => item.id === analysisId);
    if (analysis) {
      Object.assign(analysis, { status: "failed", error_code: args.safe_error_code, updated_at: now });
    }
    return { data: null, error: null };
  }

  if (fnName === "save_three_concepts") {
    const analysisId = String(args.target_analysis_id ?? "");
    const analysis = getTable("trend_analyses").find((item) => item.id === analysisId);
    const concepts = (args.concepts ?? []) as Row[];
    if (!analysis) return { data: null, error: { code: "PGRST116", message: "Analysis not found" } };
    for (const concept of concepts) {
      getTable("content_ideas").push({
        id: crypto.randomUUID(),
        school_id: analysis.school_id,
        trend_analysis_id: analysisId,
        title: concept.title,
        description: concept.description,
        status: "draft",
        concept_json: concept,
        created_at: now,
        updated_at: now,
      });
    }
    return { data: null, error: null };
  }

  if (fnName === "create_graphic_design_project") {
    const input = (args.project_input ?? {}) as Row;
    const id = crypto.randomUUID();
    getTable("graphic_design_projects").push({
      id,
      status: "draft",
      design_plan: null,
      plan_provider: null,
      canvas_state: null,
      provider_session_id: null,
      provider_plan_job_id: null,
      approved_asset_id: null,
      archived_at: null,
      created_at: now,
      updated_at: now,
      ...input,
    });
    return { data: id, error: null };
  }

  if (fnName === "propose_builtin_graphic_design_plan") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, { status: "planned", design_plan: args.plan, plan_provider: "builtin", updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "start_graphic_design_plan") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, {
      status: "planning",
      provider_session_id: args.remote_session_id,
      provider_plan_job_id: args.remote_job_id,
      updated_at: now,
    });
    return { data: null, error: null };
  }

  if (fnName === "fail_graphic_design_plan") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (project) Object.assign(project, { status: "draft", updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "propose_graphic_design_plan") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, { status: "planned", design_plan: args.plan, plan_provider: args.provider_name, updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "approve_builtin_graphic_design_project") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, { status: "review", updated_at: now });
    getTable("graphic_design_jobs").push({
      id: crypto.randomUUID(),
      project_id: project.id,
      provider: "builtin",
      status: "completed",
      created_at: now,
      updated_at: now,
    });
    return { data: null, error: null };
  }

  if (fnName === "approve_and_request_graphic_design_job" || fnName === "request_graphic_design_job") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    const jobId = crypto.randomUUID();
    Object.assign(project, { status: "generating", updated_at: now });
    getTable("graphic_design_jobs").push({
      id: jobId,
      project_id: project.id,
      provider: project.plan_provider ?? "provider",
      status: "queued",
      request_payload: args.payload ?? {},
      created_at: now,
      updated_at: now,
    });
    return { data: jobId, error: null };
  }

  if (fnName === "start_graphic_design_job") {
    const job = getTable("graphic_design_jobs").find((item) => item.id === args.target_job_id);
    if (!job) return { data: null, error: { code: "PGRST116", message: "Job not found" } };
    Object.assign(job, { status: "running", provider_job_id: args.remote_job_id, provider: args.provider_name, updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "fail_graphic_design_job") {
    const job = getTable("graphic_design_jobs").find((item) => item.id === args.target_job_id);
    if (job) Object.assign(job, { status: "failed", error_code: args.safe_error_code, updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "complete_graphic_design_job") {
    const job = getTable("graphic_design_jobs").find((item) => item.id === args.target_job_id);
    if (job) {
      Object.assign(job, { status: "completed", result: args.result, updated_at: now });
      const project = getTable("graphic_design_projects").find((item) => item.id === job.project_id);
      if (project) Object.assign(project, { status: "review", updated_at: now });
    }
    return { data: null, error: null };
  }

  if (fnName === "save_graphic_design_canvas") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, { canvas_state: args.state, updated_at: now });
    return { data: null, error: null };
  }

  if (fnName === "record_graphic_design_asset") {
    const job = getTable("graphic_design_jobs").find((item) => item.id === args.target_job_id);
    const input = (args.asset_input ?? {}) as Row;
    const id = crypto.randomUUID();
    getTable("graphic_design_assets").push({
      id,
      project_id: job?.project_id ?? null,
      job_id: args.target_job_id,
      school_asset_id: args.target_school_asset_id,
      storage_path: args.target_storage_path,
      created_at: now,
      ...input,
    });
    return { data: id, error: null };
  }

  if (fnName === "approve_graphic_design_asset") {
    const project = getTable("graphic_design_projects").find((item) => item.id === args.target_project_id);
    if (!project) return { data: null, error: { code: "PGRST116", message: "Project not found" } };
    Object.assign(project, { status: "completed", approved_asset_id: args.target_asset_id, updated_at: now });
    return { data: null, error: null };
  }

  return { data: null, error: { message: `Unknown mock RPC: ${fnName}` } };
}

export function createMockSupabaseClient(cookies: MockCookieAdapter) {
  const state = getState();

  return {
    auth: {
      async getUser() {
        return { data: { user: getCurrentUser(cookies) }, error: null };
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || password.length < 8) {
          return {
            data: { user: null, session: null },
            error: { code: "invalid_credentials", status: 400, message: "Invalid email or password" },
          };
        }
        let user = Array.from(state.users.values()).find((item) => item.email === cleanEmail);
        if (!user) {
          user = {
            id: crypto.randomUUID(),
            email: cleanEmail,
            user_metadata: { full_name: cleanEmail.split("@")[0] ?? "Operator" },
          };
          state.users.set(user.id, user);
          getTable("profiles").push({
            id: user.id,
            email: user.email,
            full_name: String(user.user_metadata.full_name ?? ""),
            global_role: "operator",
            created_at: new Date().toISOString(),
          });
        }
        cookies.set(MOCK_USER_COOKIE, user.id, { path: "/", httpOnly: true, sameSite: "lax" });
        return { data: { user, session: { user } }, error: null };
      },
      async signUp({ email, password, options }: { email: string; password: string; options?: { data?: Record<string, unknown> } }) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || password.length < 8) {
          return {
            data: { user: null, session: null },
            error: { code: "signup_invalid", status: 400, message: "Invalid sign-up details" },
          };
        }
        const existing = Array.from(state.users.values()).find((item) => item.email === cleanEmail);
        const user: MockUser = existing ?? {
          id: crypto.randomUUID(),
          email: cleanEmail,
          user_metadata: options?.data ?? {},
        };
        state.users.set(user.id, user);
        return { data: { user, session: null }, error: null };
      },
      async signOut() {
        cookies.remove(MOCK_USER_COOKIE);
        return { error: null };
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null };
      },
      async updateUser({ password }: { password?: string }) {
        if (!password || password.length < 8) {
          return { data: { user: null }, error: { code: "weak_password", status: 400, message: "Password must be at least 8 characters" } };
        }
        return { data: { user: getCurrentUser(cookies) }, error: null };
      },
    },
    from(table: string) {
      return new MockQueryBuilder(table);
    },
    async rpc(fnName: string, args: Record<string, unknown> = {}) {
      const actor = getCurrentUser(cookies);
      const actorId = typeof args.actor_user_id === "string"
        ? args.actor_user_id
        : actor?.id ?? "11111111-1111-4111-8111-111111111111";
      return handleRpc(fnName, args, actorId);
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, body: ArrayBuffer | Uint8Array, options?: { contentType?: string }) {
            const bytes = body instanceof Uint8Array ? body : new Uint8Array(body);
            state.storage.set(`${bucket}:${path}`, {
              bytes,
              contentType: options?.contentType ?? "application/octet-stream",
            });
            return { data: { path }, error: null };
          },
          async remove(paths: string[]) {
            for (const item of paths) state.storage.delete(`${bucket}:${item}`);
            return { data: paths, error: null };
          },
          async download(path: string) {
            const stored = state.storage.get(`${bucket}:${path}`);
            if (!stored) return { data: null, error: { message: "Object not found" } };
            const copy = new Uint8Array(stored.bytes);
            return { data: new Blob([copy.buffer], { type: stored.contentType }), error: null };
          },
          async createSignedUrl(path: string) {
            const stored = state.storage.get(`${bucket}:${path}`);
            if (!stored) return { data: { signedUrl: "" }, error: { message: "Object not found" } };
            const base64 = Buffer.from(stored.bytes).toString("base64");
            return { data: { signedUrl: `data:${stored.contentType};base64,${base64}` }, error: null };
          },
        };
      },
    },
  };
}
