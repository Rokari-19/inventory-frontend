import {
  useCallback, useEffect, useMemo, useState,
  type FormEvent, type ReactNode, type InputHTMLAttributes,
  type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from "react";
import {
  ArrowDownRight, ArrowLeftRight, ArrowUpRight, Boxes, Building2,
  Check, CheckCircle2, ChevronDown, CircleAlert, Clock3,
  FileText, History, LayoutDashboard, LogOut, Menu, Package, PackagePlus,
  Plus, Search, ShieldCheck, ShoppingCart, SlidersHorizontal, Tags, Truck,
  Users, Warehouse, X,
} from "lucide-react";
import { ApiError, apiList, createRequestContext, login } from "./api";
import type {
  Category, InventoryData, Location, OrganizationMembership,
  OpeningStockImport, Product, PurchaseOrder, PurchaseReceipt, Role, Sale, StockAdjustment, StockBalance,
  StockMovement, StockTransfer, Supplier, UnitOfMeasure,
} from "./types";

const API = "/api/v2/operations";

const EMPTY_DATA: InventoryData = {
  locations: [], products: [], categories: [], units: [], suppliers: [],
  stock: [], movements: [], purchaseOrders: [], transfers: [],
  adjustments: [], sales: [], purchaseReceipts: [], openingStockImports: [],
};

type PageKey =
  | "overview" | "inventory" | "purchase-orders" | "transfers" | "sales"
  | "suppliers" | "catalogue" | "adjustments" | "locations" | "movements";

type ToastState = { message: string; tone: "success" | "error" } | null;
type RequestContext = ReturnType<typeof createRequestContext>;
type Notify = (message: string, tone?: "success" | "error") => void;

function messageFromError(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "The request could not be completed.";
}

function numberValue(value: string | number | null | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function quantity(value: string | number | null | undefined): string {
  return new Intl.NumberFormat("en-NG", { maximumFractionDigits: 3 }).format(numberValue(value));
}

function money(value: string | number | null | undefined): string {
  return new Intl.NumberFormat("en-NG", {
    style: "currency", currency: "NGN", maximumFractionDigits: 2,
  }).format(numberValue(value));
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-NG", {
    day: "2-digit", month: "short", year: "numeric",
  }).format(date);
}

function dateTimeLabel(value: string | null | undefined): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Not recorded";
  return new Intl.DateTimeFormat("en-NG", {
    day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(date);
}

function titleCase(value: string): string {
  return value.toLowerCase().replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function isManager(role: Role): boolean {
  return role === "OWNER" || role === "ADMIN" || role === "MANAGER";
}

function canDispatch(role: Role): boolean {
  return isManager(role) || role === "STOREKEEPER";
}

function StatusBadge({ value }: { value: string }) {
  const status = value.toLowerCase().replaceAll("_", "-");
  return <span className={"status-badge status-" + status}>{titleCase(value)}</span>;
}

function Button({
  children, onClick, variant = "primary", size = "normal", disabled = false, type = "button",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "normal" | "small";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  return (
    <button className={"button button-" + variant + " button-" + size} onClick={onClick}
      disabled={disabled} type={type}>
      {children}
    </button>
  );
}

function Modal({
  title, description, onClose, children, wide = false,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={"modal" + (wide ? " modal-wide" : "")} role="dialog" aria-modal="true"
        aria-labelledby="modal-title">
        <header className="modal-header">
          <div>
            <h2 id="modal-title">{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>
        </header>
        {children}
      </section>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="form-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="form-control" {...props} />;
}

function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="form-control" {...props} />;
}

function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className="form-control form-textarea" {...props} />;
}

function ModalActions({ onCancel, busy, label = "Save record" }: {
  onCancel: () => void; busy: boolean; label?: string;
}) {
  return (
    <div className="modal-actions">
      <Button variant="secondary" onClick={onCancel}>Cancel</Button>
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : label}</Button>
    </div>
  );
}

function TableCard({
  title, description, action, children, empty, className = "",
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  empty?: boolean;
  className?: string;
}) {
  return (
    <section className={"panel table-card " + className}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
      {empty ? <div className="empty-state"><div className="empty-icon"><Boxes size={21} /></div>
        <strong>Nothing to show yet</strong><span>Records will appear here as your team uses the system.</span></div>
        : <div className="table-scroll"><table>{children}</table></div>}
    </section>
  );
}

function PageHeading({
  eyebrow, title, description, action,
}: { eyebrow?: string; title: string; description: string; action?: ReactNode }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && <div className="page-heading-action">{action}</div>}
    </div>
  );
}

function MetricCard({
  label, value, detail, icon: Icon, tone = "blue",
}: {
  label: string; value: string; detail: string; icon: typeof Boxes; tone?: string;
}) {
  return (
    <article className="metric-card">
      <div className={"metric-icon metric-" + tone}><Icon size={19} /></div>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-detail">{detail}</div>
    </article>
  );
}

function MovementRows({ rows }: { rows: StockMovement[] }) {
  return <tbody>
    {rows.map((movement) => (
      <tr key={movement.id}>
        <td><div className="table-primary">{movement.product_name}</div><div className="table-secondary">{movement.sku}</div></td>
        <td>{movement.location_name}</td>
        <td><span className={"movement-type movement-" + movement.movement_type.toLowerCase()}>{titleCase(movement.movement_type)}</span></td>
        <td className={numberValue(movement.quantity_delta) < 0 ? "number-negative" : "number-positive"}>
          {numberValue(movement.quantity_delta) > 0 ? "+" : ""}{quantity(movement.quantity_delta)}
        </td>
        <td>{movement.reference || "—"}</td>
        <td>{dateTimeLabel(movement.created_at)}</td>
      </tr>
    ))}
  </tbody>;
}

function OverviewPage({
  data, locationFilter, role, onNavigate,
}: {
  data: InventoryData; locationFilter: string; role: Role; onNavigate: (page: PageKey) => void;
}) {
  const scopedStock = data.stock.filter((row) => locationFilter === "all" || String(row.location) === locationFilter);
  const lowStock = scopedStock.filter((row) => row.is_low_stock);
  const pendingPurchases = data.purchaseOrders.filter((row) => row.status === "DRAFT").length;
  const pendingTransfers = data.transfers.filter((row) => row.status === "PENDING").length;
  const pendingAdjustments = data.adjustments.filter((row) => row.status === "PENDING").length;
  const pending = pendingPurchases + pendingTransfers + pendingAdjustments;
  const totalUnits = scopedStock.reduce((sum, row) => sum + numberValue(row.quantity), 0);
  const recent = [...data.movements].filter((row) => locationFilter === "all" || String(row.location) === locationFilter)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 6);

  return (
    <>
      <PageHeading eyebrow="OVERVIEW" title="Good to have you back"
        description="Here’s what is happening across your inventory today."
        action={<Button variant="secondary" onClick={() => onNavigate("movements")}><History size={16} /> View stock ledger</Button>} />
      <div className="metric-grid">
        <MetricCard label="Active products" value={quantity(data.products.filter((p) => p.is_active).length)}
          detail="Across your product catalogue" icon={Package} tone="blue" />
        <MetricCard label="Units in stock" value={quantity(totalUnits)}
          detail="Current on-hand quantity" icon={Boxes} tone="green" />
        <MetricCard label="Low stock items" value={quantity(lowStock.length)}
          detail="At or below reorder level" icon={CircleAlert} tone="amber" />
        <MetricCard label="Pending actions" value={quantity(pending)}
          detail="Orders, transfers and adjustments" icon={Clock3} tone="violet" />
      </div>

      <div className="dashboard-grid">
        <TableCard title="Recent stock movements" description="The latest activity recorded in the stock ledger."
          action={<button className="text-button" onClick={() => onNavigate("movements")}>View all <ArrowUpRight size={14} /></button>}
          empty={recent.length === 0}>
          <thead><tr><th>Product</th><th>Location</th><th>Movement</th><th>Change</th><th>Reference</th><th>Date</th></tr></thead>
          <MovementRows rows={recent} />
        </TableCard>

        <section className="panel low-stock-panel">
          <div className="panel-heading">
            <div><h2>Needs attention</h2><p>Items approaching or below minimum stock.</p></div>
            <span className="count-badge">{lowStock.length}</span>
          </div>
          {lowStock.length === 0 ? (
            <div className="empty-state compact"><div className="empty-icon"><CheckCircle2 size={20} /></div>
              <strong>Stock levels look healthy</strong><span>No low-stock balances for this branch.</span></div>
          ) : (
            <div className="attention-list">
              {lowStock.slice(0, 6).map((item) => (
                <div className="attention-row" key={item.id}>
                  <div className="product-avatar"><Package size={17} /></div>
                  <div className="attention-name"><strong>{item.product_name}</strong><span>{item.sku} · {item.location_name}</span></div>
                  <div className="attention-quantity"><strong>{quantity(item.quantity)} {item.unit_symbol}</strong>
                    <span>Reorder at {quantity(item.reorder_level)}</span></div>
                </div>
              ))}
            </div>
          )}
          <button className="panel-footer-link" onClick={() => onNavigate("inventory")}>Open inventory <ArrowUpRight size={14} /></button>
        </section>
      </div>

      <div className="quick-actions">
        <div><div className="eyebrow">GET THINGS DONE</div><h2>Quick actions</h2></div>
        <div className="quick-action-list">
          <button onClick={() => onNavigate("inventory")}><PackagePlus size={17} /><span>Add products</span><ArrowUpRight size={14} /></button>
          <button onClick={() => onNavigate("purchase-orders")}><ShoppingCart size={17} /><span>New purchase order</span><ArrowUpRight size={14} /></button>
          <button onClick={() => onNavigate("transfers")}><ArrowLeftRight size={17} /><span>Move stock</span><ArrowUpRight size={14} /></button>
          <button onClick={() => onNavigate("sales")}><ArrowDownRight size={17} /><span>Record a sale</span><ArrowUpRight size={14} /></button>
          {role !== "SALES" && <button onClick={() => onNavigate("adjustments")}><SlidersHorizontal size={17} /><span>Adjust stock</span><ArrowUpRight size={14} /></button>}
        </div>
      </div>
    </>
  );
}

function ProductModal({
  api, data, onClose, onSaved, notify, existing,
}: { api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify; existing?: Product }) {
  const [sku, setSku] = useState(existing?.sku || "");
  const [name, setName] = useState(existing?.name || "");
  const [category, setCategory] = useState(String(existing?.category || ""));
  const [unit, setUnit] = useState(String(existing?.unit || ""));
  const [reorder, setReorder] = useState(existing?.reorder_level || "0");
  const [description, setDescription] = useState(existing?.description || "");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const payload = {
        sku, name, category: Number(category), unit: Number(unit),
        reorder_level: reorder, description, is_active: existing?.is_active ?? true,
      };
      if (existing) await api.patch(API + "/products/" + existing.id + "/", payload);
      else await api.post(API + "/products/", payload);
      notify(existing ? "Product details updated." : "Product added to the catalogue.");
      onSaved();
      onClose();
    } catch (error) {
      notify(messageFromError(error), "error");
    } finally {
      setBusy(false);
    }
  };

  return <Modal title={existing ? "Edit product" : "Add product"} description={existing ? "Update the product catalogue details." : "Create a product that can be stocked, transferred and sold."} onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <div className="form-grid">
        <Field label="SKU"><Input value={sku} onChange={(e) => setSku(e.target.value)} required placeholder="e.g. CEM-50KG" /></Field>
        <Field label="Product name"><Input value={name} onChange={(e) => setName(e.target.value)} required placeholder="e.g. 50kg cement" /></Field>
        <Field label="Category"><Select value={category} onChange={(e) => setCategory(e.target.value)} required>
          <option value="">Choose category</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </Select></Field>
        <Field label="Unit of measure"><Select value={unit} onChange={(e) => setUnit(e.target.value)} required>
          <option value="">Choose unit</option>{data.units.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.symbol})</option>)}
        </Select></Field>
        <Field label="Reorder level"><Input type="number" step="0.001" min="0" value={reorder} onChange={(e) => setReorder(e.target.value)} required /></Field>
      </div>
      <Field label="Description"><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Optional product details" /></Field>
      {(data.categories.length === 0 || data.units.length === 0) && <p className="form-notice">Create at least one category and unit of measure in Catalogue before adding a product.</p>}
      <ModalActions onCancel={onClose} busy={busy} label={existing ? "Save changes" : "Create product"} />
    </form>
  </Modal>;
}

function OpeningBalanceModal({
  api, data, onClose, onSaved, notify,
}: { api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify }) {
  const [product, setProduct] = useState("");
  const [location, setLocation] = useState("");
  const [quantityValue, setQuantityValue] = useState("");
  const [reference, setReference] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.post(API + "/opening-stock-imports/", {
        location: Number(location), reference, idempotency_key: idempotencyKey,
        rows: [{ product: Number(product), quantity: quantityValue }],
      });
      notify("Opening stock posted.");
      onSaved();
      onClose();
    } catch (error) {
      notify(messageFromError(error), "error");
    } finally {
      setBusy(false);
    }
  };

  return <Modal title="Post opening stock" description="This is a one-time starting balance for a product at a location." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Import reference"><Input required maxLength={64} value={reference} onChange={(e) => { setReference(e.target.value); setIdempotencyKey(crypto.randomUUID()); }} placeholder="OPENING-2026-001" /></Field>
      <Field label="Product"><Select value={product} onChange={(e) => { setProduct(e.target.value); setIdempotencyKey(crypto.randomUUID()); }} required>
        <option value="">Select product</option>{data.products.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sku}</option>)}
      </Select></Field>
      <Field label="Location"><Select value={location} onChange={(e) => { setLocation(e.target.value); setIdempotencyKey(crypto.randomUUID()); }} required>
        <option value="">Select location</option>{data.locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select></Field>
      <Field label="Counted quantity"><Input type="number" min="0.001" step="0.001" required value={quantityValue} onChange={(e) => { setQuantityValue(e.target.value); setIdempotencyKey(crypto.randomUUID()); }} /></Field>
      <p className="form-notice">Opening stock is only accepted before any other stock movement exists for this product and location.</p>
      <ModalActions onCancel={onClose} busy={busy} label="Post opening balance" />
    </form>
  </Modal>;
}

function InventoryPage({ api, data, locationFilter, role, refresh, notify, search }: {
  api: RequestContext; data: InventoryData; locationFilter: string; role: Role;
  refresh: () => void; notify: Notify; search: string;
}) {
  const [showProduct, setShowProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [showOpening, setShowOpening] = useState(false);
  const scopedStock = data.stock.filter((item) => locationFilter === "all" || String(item.location) === locationFilter);
  const rows = data.products.filter((product) =>
    (product.name + " " + product.sku).toLowerCase().includes(search.toLowerCase())
  ).map((product) => {
    const balances = scopedStock.filter((item) => item.product === product.id);
    const total = balances.reduce((sum, item) => sum + numberValue(item.quantity), 0);
    const low = balances.some((item) => item.is_low_stock);
    return { product, total, low, balances };
  });

  return <>
    <PageHeading eyebrow="INVENTORY" title="Product inventory"
      description="Track quantities, reorder points and product details across your branches."
      action={<div className="button-row">
        {isManager(role) && <Button variant="secondary" onClick={() => setShowOpening(true)}><PackagePlus size={16} /> Opening stock</Button>}
        {isManager(role) && <Button onClick={() => { setEditingProduct(null); setShowProduct(true); }}><Plus size={16} /> Add product</Button>}
      </div>} />
    <div className="inline-summary">
      <span><strong>{rows.length}</strong> products</span>
      <span><strong>{scopedStock.length}</strong> stock balances</span>
      <span><strong>{scopedStock.filter((item) => item.is_low_stock).length}</strong> low stock</span>
    </div>
    <TableCard title="All products" description="Product quantities are summed across the selected branch scope." empty={rows.length === 0}>
      <thead><tr><th>Product</th><th>Category</th><th>On hand</th><th>Reorder level</th><th>Branch balances</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{rows.map(({ product, total, low, balances }) => (
        <tr key={product.id}>
          <td><div className="table-product"><div className="product-avatar"><Package size={17} /></div>
            <div><div className="table-primary">{product.name}</div><div className="table-secondary">{product.sku}</div></div></div></td>
          <td>{product.category_name || data.categories.find((c) => c.id === product.category)?.name || "—"}</td>
          <td><strong>{quantity(total)} {product.unit_symbol}</strong></td>
          <td>{quantity(product.reorder_level)} {product.unit_symbol}</td>
          <td><div className="branch-pills">{balances.slice(0, 3).map((item) => <span key={item.id}>{item.location_name}: {quantity(item.quantity)}</span>)}
            {balances.length === 0 && <span className="muted">No balance recorded</span>}
            {balances.length > 3 && <span>+{balances.length - 3} more</span>}</div></td>
          <td>{!product.is_active ? <StatusBadge value="INACTIVE" /> : low ? <StatusBadge value="LOW_STOCK" /> : <StatusBadge value="IN_STOCK" />}</td>
          <td>{isManager(role) ? <Button size="small" variant="secondary" onClick={() => setEditingProduct(product)}>Edit</Button> : <span className="muted">—</span>}</td>
        </tr>
      ))}</tbody>
    </TableCard>
    <TableCard title="Opening stock import history" description="One-time initial stock loads recorded for each branch." empty={data.openingStockImports.length === 0}>
      <thead><tr><th>Reference</th><th>Branch</th><th>Products</th><th>Imported</th></tr></thead>
      <tbody>{data.openingStockImports.map((record) => (
        <tr key={record.id}>
          <td><strong>{record.reference}</strong></td>
          <td>{data.locations.find((location) => location.id === record.location)?.name || `Location #${record.location}`}</td>
          <td>{record.lines.length}</td>
          <td>{dateTimeLabel(record.created_at)}</td>
        </tr>
      ))}</tbody>
    </TableCard>
    {(showProduct || editingProduct) && <ProductModal api={api} data={data} existing={editingProduct || undefined}
      onClose={() => { setShowProduct(false); setEditingProduct(null); }} onSaved={refresh} notify={notify} />}
    {showOpening && <OpeningBalanceModal api={api} data={data} onClose={() => setShowOpening(false)} onSaved={refresh} notify={notify} />}
  </>;
}

function SupplierModal({ api, onClose, onSaved, notify, existing }: {
  api: RequestContext; onClose: () => void; onSaved: () => void; notify: Notify; existing?: Supplier;
}) {
  const [name, setName] = useState(existing?.name || "");
  const [email, setEmail] = useState(existing?.email || "");
  const [phone, setPhone] = useState(existing?.phone || "");
  const [address, setAddress] = useState(existing?.address || "");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const payload = { name, email, phone, address, is_active: existing?.is_active ?? true };
      if (existing) await api.patch(API + "/suppliers/" + existing.id + "/", payload);
      else await api.post(API + "/suppliers/", payload);
      notify(existing ? "Supplier details updated." : "Supplier added."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title={existing ? "Edit supplier" : "Add supplier"} description="Save supplier contact details for purchase orders." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Supplier name"><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <div className="form-grid">
        <Field label="Email"><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Phone"><Input value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      </div>
      <Field label="Address"><Textarea rows={3} value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
      <ModalActions onCancel={onClose} busy={busy} label={existing ? "Save changes" : "Save supplier"} />
    </form>
  </Modal>;
}

function SuppliersPage({ api, data, role, refresh, notify, search }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify; search: string;
}) {
  const [showModal, setShowModal] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const rows = data.suppliers.filter((item) => item.name.toLowerCase().includes(search.toLowerCase()));
  return <>
    <PageHeading eyebrow="PROCUREMENT" title="Suppliers" description="Keep supplier details in one place for purchasing and receiving."
      action={isManager(role) ? <Button onClick={() => { setEditingSupplier(null); setShowModal(true); }}><Plus size={16} /> Add supplier</Button> : undefined} />
    <div className="metric-grid metric-grid-small">
      <MetricCard label="Total suppliers" value={quantity(data.suppliers.length)} detail="In this organization" icon={Users} />
      <MetricCard label="Active suppliers" value={quantity(data.suppliers.filter((s) => s.is_active).length)} detail="Available for purchasing" icon={CheckCircle2} tone="green" />
    </div>
    <TableCard title="Supplier directory" description="Contact details recorded for each supplier." empty={rows.length === 0}>
      <thead><tr><th>Supplier</th><th>Email</th><th>Phone</th><th>Address</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((supplier) => <tr key={supplier.id}>
        <td><div className="table-product"><div className="supplier-avatar"><Building2 size={17} /></div><div className="table-primary">{supplier.name}</div></div></td>
        <td>{supplier.email || "—"}</td><td>{supplier.phone || "—"}</td><td className="address-cell">{supplier.address || "—"}</td>
        <td><StatusBadge value={supplier.is_active ? "ACTIVE" : "INACTIVE"} /></td>
        <td>{isManager(role) ? <Button size="small" variant="secondary" onClick={() => setEditingSupplier(supplier)}>Edit</Button> : <span className="muted">—</span>}</td>
      </tr>)}</tbody>
    </TableCard>
    {(showModal || editingSupplier) && <SupplierModal api={api} existing={editingSupplier || undefined}
      onClose={() => { setShowModal(false); setEditingSupplier(null); }} onSaved={refresh} notify={notify} />}
  </>;
}

function PurchaseOrderModal({ api, data, onClose, onSaved, notify }: {
  api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [supplier, setSupplier] = useState("");
  const [destination, setDestination] = useState("");
  const [reference, setReference] = useState("");
  const [product, setProduct] = useState("");
  const [orderedQuantity, setOrderedQuantity] = useState("1");
  const [unitCost, setUnitCost] = useState("0");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api.post(API + "/purchase-orders/", {
        supplier: Number(supplier), destination: Number(destination), reference,
        lines: [{ product: Number(product), ordered_quantity: orderedQuantity, unit_cost: unitCost }],
      });
      notify("Purchase order created as a draft."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title="New purchase order" description="Create a draft, then approve it before recording a delivery." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Order reference"><Input required value={reference} onChange={(e) => setReference(e.target.value)} placeholder="PO-2026-001" /></Field>
      <div className="form-grid">
        <Field label="Supplier"><Select required value={supplier} onChange={(e) => setSupplier(e.target.value)}>
          <option value="">Choose supplier</option>{data.suppliers.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select></Field>
        <Field label="Receiving branch"><Select required value={destination} onChange={(e) => setDestination(e.target.value)}>
          <option value="">Choose branch</option>{data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select></Field>
      </div>
      <div className="form-section-label">First order line</div>
      <Field label="Product"><Select required value={product} onChange={(e) => setProduct(e.target.value)}>
        <option value="">Choose product</option>{data.products.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
      </Select></Field>
      <div className="form-grid">
        <Field label="Quantity"><Input required type="number" min="0.001" step="0.001" value={orderedQuantity} onChange={(e) => setOrderedQuantity(e.target.value)} /></Field>
        <Field label="Unit cost (₦)"><Input required type="number" min="0" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} /></Field>
      </div>
      <p className="form-notice">This form creates one line. The API supports multiple lines per purchase order.</p>
      <ModalActions onCancel={onClose} busy={busy} label="Create draft order" />
    </form>
  </Modal>;
}

function PurchaseReceiptModal({ api, order, onClose, onSaved, notify }: {
  api: RequestContext; order: PurchaseOrder; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [values, setValues] = useState<Record<number, string>>(() =>
    Object.fromEntries(order.lines.filter((l) => numberValue(l.outstanding_quantity) > 0)
      .map((l) => [l.id, l.outstanding_quantity])));
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    const lines = Object.entries(values).filter(([, value]) => numberValue(value) > 0)
      .map(([id, value]) => ({ purchase_order_line: Number(id), quantity: value }));
    if (!lines.length) { notify("Enter at least one received quantity.", "error"); setBusy(false); return; }
    try {
      await api.post(API + "/purchase-orders/" + order.id + "/receive/", {
        idempotency_key: idempotencyKey, lines,
      });
      notify("Purchase receipt posted to stock."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title={"Receive " + order.reference} description="Enter the quantities physically received. Retrying a request uses its own receipt key." onClose={onClose} wide>
    <form className="modal-form" onSubmit={submit}>
      <div className="receive-list">
        {order.lines.filter((line) => numberValue(line.outstanding_quantity) > 0).map((line) => (
          <div className="receive-line" key={line.id}>
            <div><strong>{line.product_name}</strong><span>{line.sku} · {quantity(line.outstanding_quantity)} {line.unit_symbol} outstanding</span></div>
            <Field label="Received">
              <Input type="number" min="0" max={line.outstanding_quantity} step="0.001"
                value={values[line.id] || ""} onChange={(e) => { setValues((current) => ({ ...current, [line.id]: e.target.value })); setIdempotencyKey(crypto.randomUUID()); }} />
            </Field>
          </div>
        ))}
      </div>
      <ModalActions onCancel={onClose} busy={busy} label="Post receipt" />
    </form>
  </Modal>;
}

function PurchaseOrdersPage({ api, data, role, refresh, notify, locationFilter }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify; locationFilter: string;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const visible = data.purchaseOrders.filter((order) => locationFilter === "all" || String(order.destination) === locationFilter);
  const run = async (order: PurchaseOrder, action: string) => {
    try {
      if (action === "cancel" && !window.confirm("Cancel " + order.reference + "?")) return;
      await api.post(API + "/purchase-orders/" + order.id + "/" + action + "/", {});
      notify("Purchase order " + action + " completed."); refresh();
    } catch (error) { notify(messageFromError(error), "error"); }
  };
  return <>
    <PageHeading eyebrow="PROCUREMENT" title="Purchase orders" description="Manage supplier orders from draft through approval and delivery."
      action={isManager(role) ? <Button onClick={() => setShowCreate(true)}><Plus size={16} /> New purchase order</Button> : undefined} />
    <div className="workflow-strip">
      <div><span className="workflow-dot dot-draft" /><strong>{visible.filter((p) => p.status === "DRAFT").length}</strong><span>Draft</span></div>
      <div><span className="workflow-dot dot-progress" /><strong>{visible.filter((p) => ["APPROVED", "PART_RECEIVED"].includes(p.status)).length}</strong><span>Awaiting delivery</span></div>
      <div><span className="workflow-dot dot-done" /><strong>{visible.filter((p) => p.status === "RECEIVED").length}</strong><span>Received</span></div>
    </div>
    <TableCard title="Orders" description="Approve purchase orders before accepting stock into a branch." empty={visible.length === 0}>
      <thead><tr><th>Reference</th><th>Supplier</th><th>Destination</th><th>Order lines</th><th>Estimated cost</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{visible.map((order) => {
        const total = order.lines.reduce((sum, line) => sum + numberValue(line.unit_cost) * numberValue(line.ordered_quantity), 0);
        return <tr key={order.id}>
          <td><div className="table-primary">{order.reference}</div><div className="table-secondary">{dateLabel(order.created_at)}</div></td>
          <td>{order.supplier_name}</td><td>{order.destination_name}</td>
          <td>{order.lines.length} line(s)</td><td>{money(total)}</td><td><StatusBadge value={order.status} /></td>
          <td><div className="row-actions">
            {isManager(role) && order.status === "DRAFT" && <Button size="small" onClick={() => run(order, "approve")}>Approve</Button>}
            {canDispatch(role) && ["APPROVED", "PART_RECEIVED"].includes(order.status) && <Button size="small" variant="secondary" onClick={() => setReceiving(order)}>Receive</Button>}
            {isManager(role) && ["DRAFT", "APPROVED"].includes(order.status) && <Button size="small" variant="ghost" onClick={() => run(order, "cancel")}>Cancel</Button>}
            {["RECEIVED", "CANCELLED"].includes(order.status) && <span className="muted">No actions</span>}
          </div></td>
        </tr>;
      })}</tbody>
    </TableCard>
    <TableCard title="Receipt history" description="Posted deliveries recorded against approved purchase orders." empty={data.purchaseReceipts.length === 0}>
      <thead><tr><th>Purchase order</th><th>Received</th><th>Lines</th><th>Receipt key</th></tr></thead>
      <tbody>{data.purchaseReceipts.map((receipt) => (
        <tr key={receipt.id}>
          <td>{data.purchaseOrders.find((order) => order.id === receipt.purchase_order)?.reference || `Order #${receipt.purchase_order}`}</td>
          <td>{dateTimeLabel(receipt.received_at)}</td>
          <td>{receipt.lines.length}</td>
          <td className="table-secondary">{receipt.idempotency_key}</td>
        </tr>
      ))}</tbody>
    </TableCard>
    {showCreate && <PurchaseOrderModal api={api} data={data} onClose={() => setShowCreate(false)} onSaved={refresh} notify={notify} />}
    {receiving && <PurchaseReceiptModal api={api} order={receiving} onClose={() => setReceiving(null)} onSaved={refresh} notify={notify} />}
  </>;
}

function TransferModal({ api, data, onClose, onSaved, notify }: {
  api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [reference, setReference] = useState("");
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [product, setProduct] = useState("");
  const [quantityValue, setQuantityValue] = useState("1");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api.post(API + "/transfers/", {
        reference, source: Number(source), destination: Number(destination),
        lines: [{ product: Number(product), quantity: quantityValue }],
      });
      notify("Transfer request submitted for approval."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title="Request stock transfer" description="Choose the sending and receiving branches. The transfer must be approved before dispatch." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Transfer reference"><Input required value={reference} onChange={(e) => setReference(e.target.value)} placeholder="TR-2026-001" /></Field>
      <div className="form-grid">
        <Field label="From branch"><Select required value={source} onChange={(e) => setSource(e.target.value)}>
          <option value="">Select source</option>{data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select></Field>
        <Field label="To branch"><Select required value={destination} onChange={(e) => setDestination(e.target.value)}>
          <option value="">Select destination</option>{data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </Select></Field>
      </div>
      <Field label="Product"><Select required value={product} onChange={(e) => setProduct(e.target.value)}>
        <option value="">Select product</option>{data.products.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
      </Select></Field>
      <Field label="Quantity"><Input type="number" min="0.001" step="0.001" required value={quantityValue} onChange={(e) => setQuantityValue(e.target.value)} /></Field>
      <ModalActions onCancel={onClose} busy={busy} label="Request transfer" />
    </form>
  </Modal>;
}

function TransferReceiveModal({ api, transfer, onClose, onSaved, notify }: {
  api: RequestContext; transfer: StockTransfer; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [values, setValues] = useState<Record<number, { received: string; reason: string }>>(() =>
    Object.fromEntries(transfer.lines.map((line) => [line.id, { received: line.quantity, reason: "" }])),
  );
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const lines = transfer.lines.map((line) => ({
        transfer_line: line.id,
        received_quantity: values[line.id]?.received ?? line.quantity,
        discrepancy_reason: values[line.id]?.reason ?? "",
      }));
      await api.post(API + "/transfers/" + transfer.id + "/receive/", { lines });
      notify("Transfer receipt recorded and reconciled."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title={"Receive " + transfer.reference} description="Confirm the physical quantity received at the destination branch." onClose={onClose} wide>
    <form className="modal-form" onSubmit={submit}>
      <div className="receive-list">
        {transfer.lines.map((line) => (
          <div className="transfer-receive-line" key={line.id}>
            <div className="receive-product"><strong>{line.product_name}</strong><span>{line.sku} · {quantity(line.quantity)} dispatched</span></div>
            <Field label="Received quantity"><Input type="number" min="0" max={line.quantity} step="0.001"
              value={values[line.id]?.received ?? line.quantity}
              onChange={(e) => setValues((current) => ({ ...current, [line.id]: { ...current[line.id], received: e.target.value } }))} /></Field>
            <Field label="Discrepancy reason (required when short)"><Input
              value={values[line.id]?.reason ?? ""}
              onChange={(e) => setValues((current) => ({ ...current, [line.id]: { ...current[line.id], reason: e.target.value } }))}
              placeholder="e.g. damaged in transit" /></Field>
          </div>
        ))}
      </div>
      <ModalActions onCancel={onClose} busy={busy} label="Confirm receipt" />
    </form>
  </Modal>;
}

function TransfersPage({ api, data, role, refresh, notify, locationFilter }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify; locationFilter: string;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [receiving, setReceiving] = useState<StockTransfer | null>(null);
  const visible = data.transfers.filter((transfer) =>
    locationFilter === "all" || String(transfer.source) === locationFilter || String(transfer.destination) === locationFilter
  );
  const run = async (transfer: StockTransfer, action: string) => {
    try {
      let body: Record<string, unknown> = {};
      if (action === "reject" || action === "cancel") {
        const reason = window.prompt("Reason for " + action + "ing " + transfer.reference + ":");
        if (!reason?.trim()) return;
        body = { reason: reason.trim() };
      }
      await api.post(API + "/transfers/" + transfer.id + "/" + action + "/", body);
      notify("Transfer " + action + " completed."); refresh();
    } catch (error) { notify(messageFromError(error), "error"); }
  };
  return <>
    <PageHeading eyebrow="INTERNAL LOGISTICS" title="Stock transfers" description="Move materials between branches with approval and delivery reconciliation."
      action={isManager(role) ? <Button onClick={() => setShowCreate(true)}><Plus size={16} /> Request transfer</Button> : undefined} />
    <div className="workflow-strip">
      <div><span className="workflow-dot dot-draft" /><strong>{visible.filter((t) => t.status === "PENDING").length}</strong><span>Awaiting approval</span></div>
      <div><span className="workflow-dot dot-progress" /><strong>{visible.filter((t) => t.status === "DISPATCHED").length}</strong><span>In transit</span></div>
      <div><span className="workflow-dot dot-done" /><strong>{visible.filter((t) => t.status === "RECEIVED").length}</strong><span>Reconciled</span></div>
    </div>
    <TableCard title="Transfers" description="A transfer cannot be dispatched before approval." empty={visible.length === 0}>
      <thead><tr><th>Reference</th><th>Route</th><th>Items</th><th>In transit / variance</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{visible.map((transfer) => {
        const transit = transfer.lines.reduce((sum, line) => sum + numberValue(line.in_transit_quantity), 0);
        const variance = transfer.lines.reduce((sum, line) => sum + numberValue(line.discrepancy_quantity), 0);
        return <tr key={transfer.id}>
          <td><div className="table-primary">{transfer.reference}</div><div className="table-secondary">{dateLabel(transfer.created_at)}</div></td>
          <td><div className="route-label"><span>{transfer.source_name}</span><ArrowLeftRight size={14} /><span>{transfer.destination_name}</span></div></td>
          <td>{transfer.lines.length} line(s)</td>
          <td><strong>{quantity(transit)}</strong>{variance > 0 && <div className="table-secondary">{quantity(variance)} discrepancy</div>}</td>
          <td><StatusBadge value={transfer.status} /></td>
          <td><div className="row-actions">
            {isManager(role) && transfer.status === "PENDING" && <Button size="small" onClick={() => run(transfer, "approve")}>Approve</Button>}
            {isManager(role) && transfer.status === "PENDING" && <Button size="small" variant="ghost" onClick={() => run(transfer, "reject")}>Reject</Button>}
            {isManager(role) && ["PENDING", "APPROVED"].includes(transfer.status) && <Button size="small" variant="ghost" onClick={() => run(transfer, "cancel")}>Cancel</Button>}
            {canDispatch(role) && transfer.status === "APPROVED" && <Button size="small" variant="secondary" onClick={() => run(transfer, "dispatch")}>Dispatch</Button>}
            {canDispatch(role) && transfer.status === "DISPATCHED" && <Button size="small" onClick={() => setReceiving(transfer)}>Receive</Button>}
            {["RECEIVED", "REJECTED", "CANCELLED"].includes(transfer.status) && <span className="muted">No actions</span>}
          </div></td>
        </tr>;
      })}</tbody>
    </TableCard>
    {showCreate && <TransferModal api={api} data={data} onClose={() => setShowCreate(false)} onSaved={refresh} notify={notify} />}
    {receiving && <TransferReceiveModal api={api} transfer={receiving} onClose={() => setReceiving(null)} onSaved={refresh} notify={notify} />}
  </>;
}

function SaleModal({ api, data, onClose, onSaved, notify }: {
  api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [reference, setReference] = useState("");
  const [location, setLocation] = useState("");
  const [product, setProduct] = useState("");
  const [saleQuantity, setSaleQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api.post(API + "/sales/", {
        reference, location: Number(location),
        lines: [{ product: Number(product), quantity: saleQuantity, unit_price: unitPrice }],
      });
      notify("Sale draft created. Complete it to deduct stock."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title="Record sale" description="Create a sale draft, then complete it to post stock movements." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Sale reference"><Input required value={reference} onChange={(e) => setReference(e.target.value)} placeholder="SO-2026-001" /></Field>
      <Field label="Branch"><Select required value={location} onChange={(e) => setLocation(e.target.value)}>
        <option value="">Select branch</option>{data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </Select></Field>
      <Field label="Product"><Select required value={product} onChange={(e) => setProduct(e.target.value)}>
        <option value="">Select product</option>{data.products.filter((p) => p.is_active).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
      </Select></Field>
      <div className="form-grid">
        <Field label="Quantity"><Input type="number" required min="0.001" step="0.001" value={saleQuantity} onChange={(e) => setSaleQuantity(e.target.value)} /></Field>
        <Field label="Unit price (₦)"><Input type="number" required min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} /></Field>
      </div>
      <ModalActions onCancel={onClose} busy={busy} label="Create sale draft" />
    </form>
  </Modal>;
}

function SalesPage({ api, data, role, refresh, notify, locationFilter }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify; locationFilter: string;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const visible = data.sales.filter((sale) => locationFilter === "all" || String(sale.location) === locationFilter);
  const run = async (sale: Sale) => {
    try {
      await api.post(API + "/sales/" + sale.id + "/complete/", {});
      notify("Sale completed and stock deducted.");
      refresh();
    } catch (error) { notify(messageFromError(error), "error"); }
  };
  return <>
    <PageHeading eyebrow="POINT OF SALE" title="Sales" description="Record branch sales and post stock deductions through a controlled completion step."
      action={(role === "SALES" || isManager(role)) ? <Button onClick={() => setShowCreate(true)}><Plus size={16} /> Record sale</Button> : undefined} />
    <div className="metric-grid metric-grid-small">
      <MetricCard label="Sales recorded" value={quantity(visible.length)} detail="In the selected branch scope" icon={ShoppingCart} />
      <MetricCard label="Completed" value={quantity(visible.filter((s) => s.status === "COMPLETED").length)} detail="Stock has been deducted" icon={CheckCircle2} tone="green" />
      <MetricCard label="Drafts" value={quantity(visible.filter((s) => s.status === "DRAFT").length)} detail="Awaiting completion" icon={Clock3} tone="amber" />
    </div>
    <TableCard title="Sales register" description="Voids post reversal entries; the original stock ledger entries remain unchanged." empty={visible.length === 0}>
      <thead><tr><th>Reference</th><th>Branch</th><th>Lines</th><th>Total</th><th>Created by</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{visible.map((sale) => <tr key={sale.id}>
        <td><div className="table-primary">{sale.reference}</div><div className="table-secondary">{dateLabel(sale.created_at)}</div></td>
        <td>{sale.location_name}</td><td>{sale.lines.length} item(s)</td><td>{money(sale.total)}</td><td>{sale.created_by_name}</td>
        <td><StatusBadge value={sale.status} /></td>
        <td><div className="row-actions">
          {sale.status === "DRAFT" && (role === "SALES" || isManager(role)) && <Button size="small" onClick={() => run(sale)}>Complete</Button>}
          {sale.status === "VOIDED" && <span className="muted">Reversed</span>}
        </div></td>
      </tr>)}</tbody>
    </TableCard>
    {showCreate && <SaleModal api={api} data={data} onClose={() => setShowCreate(false)} onSaved={refresh} notify={notify} />}
  </>;
}

function AdjustmentModal({ api, data, onClose, onSaved, notify }: {
  api: RequestContext; data: InventoryData; onClose: () => void; onSaved: () => void; notify: Notify;
}) {
  const [reference, setReference] = useState("");
  const [location, setLocation] = useState("");
  const [reason, setReason] = useState("");
  const [product, setProduct] = useState("");
  const [delta, setDelta] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      await api.post(API + "/adjustments/", {
        reference, location: Number(location), reason,
        lines: [{ product: Number(product), quantity_delta: delta }],
      });
      notify("Adjustment request submitted for approval."); onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title="Request stock adjustment" description="Use a positive number to add stock and a negative number to reduce it. Approval is required." onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label="Adjustment reference"><Input required value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      <Field label="Branch"><Select required value={location} onChange={(e) => setLocation(e.target.value)}>
        <option value="">Select branch</option>{data.locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </Select></Field>
      <Field label="Product"><Select required value={product} onChange={(e) => setProduct(e.target.value)}>
        <option value="">Select product</option>{data.products.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.sku}</option>)}
      </Select></Field>
      <Field label="Quantity change" hint="Example: 4.000 to add four units, -2.000 to remove two.">
        <Input type="number" step="0.001" required value={delta} onChange={(e) => setDelta(e.target.value)} />
      </Field>
      <Field label="Reason"><Textarea required rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <ModalActions onCancel={onClose} busy={busy} label="Submit for approval" />
    </form>
  </Modal>;
}

function AdjustmentsPage({ api, data, role, refresh, notify, locationFilter }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify; locationFilter: string;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const visible = data.adjustments.filter((a) => locationFilter === "all" || String(a.location) === locationFilter);
  const run = async (adjustment: StockAdjustment, action: "approve" | "reject") => {
    let body: Record<string, unknown> = {};
    if (action === "reject") {
      const reason = window.prompt("Reason for rejecting " + adjustment.reference + ":");
      if (!reason?.trim()) return;
      body = { review_note: reason.trim() };
    }
    try {
      await api.post(API + "/adjustments/" + adjustment.id + "/" + action + "/", body);
      notify("Adjustment " + action + "d."); refresh();
    } catch (error) { notify(messageFromError(error), "error"); }
  };
  return <>
    <PageHeading eyebrow="STOCK CONTROL" title="Stock adjustments" description="Record physical count differences and route them through approval."
      action={canDispatch(role) ? <Button onClick={() => setShowCreate(true)}><Plus size={16} /> Request adjustment</Button> : undefined} />
    <div className="workflow-strip">
      <div><span className="workflow-dot dot-draft" /><strong>{visible.filter((a) => a.status === "PENDING").length}</strong><span>Pending approval</span></div>
      <div><span className="workflow-dot dot-done" /><strong>{visible.filter((a) => a.status === "APPROVED").length}</strong><span>Approved</span></div>
      <div><span className="workflow-dot dot-muted" /><strong>{visible.filter((a) => a.status === "REJECTED").length}</strong><span>Rejected</span></div>
    </div>
    <TableCard title="Adjustment requests" description="Stock changes are only posted when an authorized manager approves the request." empty={visible.length === 0}>
      <thead><tr><th>Reference</th><th>Branch</th><th>Products</th><th>Reason</th><th>Requested by</th><th>Status</th><th>Actions</th></tr></thead>
      <tbody>{visible.map((adjustment) => <tr key={adjustment.id}>
        <td><div className="table-primary">{adjustment.reference}</div><div className="table-secondary">{dateLabel(adjustment.created_at)}</div></td>
        <td>{adjustment.location_name}</td>
        <td><div className="table-primary">{adjustment.lines.length} line(s)</div>
          <div className="table-secondary">{adjustment.lines.map((line) => line.sku + " " + (numberValue(line.quantity_delta) > 0 ? "+" : "") + quantity(line.quantity_delta)).join(" · ")}</div></td>
        <td className="reason-cell">{adjustment.reason}</td><td>{adjustment.created_by_name}</td><td><StatusBadge value={adjustment.status} /></td>
        <td><div className="row-actions">
          {isManager(role) && adjustment.status === "PENDING" && <>
            <Button size="small" onClick={() => run(adjustment, "approve")}>Approve</Button>
            <Button size="small" variant="ghost" onClick={() => run(adjustment, "reject")}>Reject</Button>
          </>}
          {adjustment.status !== "PENDING" && <span className="muted">Reviewed</span>}
        </div></td>
      </tr>)}</tbody>
    </TableCard>
    {showCreate && <AdjustmentModal api={api} data={data} onClose={() => setShowCreate(false)} onSaved={refresh} notify={notify} />}
  </>;
}

function CatalogueItemModal({ api, kind, onClose, onSaved, notify, existing }: {
  api: RequestContext; kind: "category" | "unit"; onClose: () => void; onSaved: () => void; notify: Notify;
  existing?: Category | UnitOfMeasure;
}) {
  const [name, setName] = useState(existing?.name || "");
  const [symbol, setSymbol] = useState(kind === "unit" && existing ? (existing as UnitOfMeasure).symbol : "");
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const path = API + (kind === "category" ? "/categories/" : "/units/");
      const payload = kind === "category" ? { name, is_active: true } : { name, symbol };
      if (existing) await api.patch(path + existing.id + "/", payload);
      else await api.post(path, payload);
      notify(existing ? "Catalogue details updated." : (kind === "category" ? "Category created." : "Unit of measure created."));
      onSaved(); onClose();
    } catch (error) { notify(messageFromError(error), "error"); }
    finally { setBusy(false); }
  };
  return <Modal title={existing ? (kind === "category" ? "Edit category" : "Edit unit of measure") : (kind === "category" ? "Add category" : "Add unit of measure")} onClose={onClose}>
    <form className="modal-form" onSubmit={submit}>
      <Field label={kind === "category" ? "Category name" : "Unit name"}><Input required value={name} onChange={(e) => setName(e.target.value)} /></Field>
      {kind === "unit" && <Field label="Symbol"><Input required maxLength={12} value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="e.g. bag, kg, m" /></Field>}
      <ModalActions onCancel={onClose} busy={busy} label={existing ? "Save changes" : "Save record"} />
    </form>
  </Modal>;
}

function CataloguePage({ api, data, role, refresh, notify }: {
  api: RequestContext; data: InventoryData; role: Role; refresh: () => void; notify: Notify;
}) {
  const [modal, setModal] = useState<"category" | "unit" | null>(null);
  const [editingItem, setEditingItem] = useState<Category | UnitOfMeasure | null>(null);
  return <>
    <PageHeading eyebrow="PRODUCT SETUP" title="Catalogue settings" description="Maintain the categories and units used by your product records." />
    <div className="two-column-panels">
      <TableCard title="Categories" description="Group similar materials together." empty={data.categories.length === 0}
        action={isManager(role) ? <Button size="small" onClick={() => { setEditingItem(null); setModal("category"); }}><Plus size={15} /> Add</Button> : undefined}>
        <thead><tr><th>Category</th><th>Products</th><th>Status</th><th>Actions</th></tr></thead>
        <tbody>{data.categories.map((category) => <tr key={category.id}>
          <td><strong>{category.name}</strong></td>
          <td>{data.products.filter((p) => p.category === category.id).length}</td>
          <td><StatusBadge value={category.is_active ? "ACTIVE" : "INACTIVE"} /></td>
          <td>{isManager(role) ? <Button size="small" variant="secondary" onClick={() => { setEditingItem(category); setModal("category"); }}>Edit</Button> : <span className="muted">—</span>}</td>
        </tr>)}</tbody>
      </TableCard>
      <TableCard title="Units of measure" description="Define the quantities used for each material." empty={data.units.length === 0}
        action={isManager(role) ? <Button size="small" onClick={() => { setEditingItem(null); setModal("unit"); }}><Plus size={15} /> Add</Button> : undefined}>
        <thead><tr><th>Unit</th><th>Symbol</th><th>Products</th><th>Actions</th></tr></thead>
        <tbody>{data.units.map((unit) => <tr key={unit.id}>
          <td><strong>{unit.name}</strong></td><td><span className="unit-chip">{unit.symbol}</span></td>
          <td>{data.products.filter((p) => p.unit === unit.id).length}</td>
          <td>{isManager(role) ? <Button size="small" variant="secondary" onClick={() => { setEditingItem(unit); setModal("unit"); }}>Edit</Button> : <span className="muted">—</span>}</td>
        </tr>)}</tbody>
      </TableCard>
    </div>
    {modal && <CatalogueItemModal key={modal + "-" + (editingItem?.id || "new")} api={api} kind={modal}
      existing={editingItem || undefined} onClose={() => { setModal(null); setEditingItem(null); }}
      onSaved={refresh} notify={notify} />}
  </>;
}

function LocationsPage({ data }: { data: InventoryData }) {
  return <>
    <PageHeading eyebrow="ORGANIZATION" title="Branches and locations" description="Review the branches your account is authorized to access." />
    <div className="location-grid">
      {data.locations.map((location) => {
        const balances = data.stock.filter((row) => row.location === location.id);
        const low = balances.filter((row) => row.is_low_stock).length;
        return <article className="location-card" key={location.id}>
          <div className="location-card-top"><div className="location-icon"><Warehouse size={20} /></div><StatusBadge value={location.is_active ? "ACTIVE" : "INACTIVE"} /></div>
          <h2>{location.name}</h2><div className="location-code">{location.code}</div>
          <p>{location.address || "No address recorded"}</p>
          <div className="location-stats"><div><strong>{balances.length}</strong><span>Stock balances</span></div>
            <div><strong>{low}</strong><span>Low stock</span></div></div>
        </article>;
      })}
    </div>
    {data.locations.length === 0 && <div className="panel empty-state"><strong>No branch assigned</strong><span>Ask an administrator to add this account to a location.</span></div>}
  </>;
}

function MovementsPage({ data, locationFilter }: { data: InventoryData; locationFilter: string }) {
  const [kind, setKind] = useState("all");
  const rows = data.movements.filter((movement) =>
    (locationFilter === "all" || String(movement.location) === locationFilter) &&
    (kind === "all" || movement.movement_type === kind)
  ).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  return <>
    <PageHeading eyebrow="AUDITABLE STOCK HISTORY" title="Stock ledger" description="Every posted quantity change is recorded here. Ledger entries cannot be edited or deleted." />
    <div className="filter-row">
      <label className="filter-select-label"><SlidersHorizontal size={15} /><Select value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="all">All movement types</option>
        {["OPENING", "RECEIPT", "SALE", "TRANSFER_OUT", "TRANSFER_IN", "ADJUSTMENT_IN", "ADJUSTMENT_OUT", "REVERSAL", "RETURN"].map((value) => <option key={value} value={value}>{titleCase(value)}</option>)}
      </Select></label>
      <span className="muted">{rows.length} movements</span>
    </div>
    <TableCard title="Movement history" description="Filtered by your assigned branch scope." empty={rows.length === 0}>
      <thead><tr><th>Product</th><th>Location</th><th>Type</th><th>Quantity change</th><th>Balance after</th><th>Reference</th><th>Recorded by</th><th>Date</th></tr></thead>
      <tbody>{rows.map((movement) => <tr key={movement.id}>
        <td><div className="table-primary">{movement.product_name}</div><div className="table-secondary">{movement.sku}</div></td>
        <td>{movement.location_name}</td><td><span className={"movement-type movement-" + movement.movement_type.toLowerCase()}>{titleCase(movement.movement_type)}</span></td>
        <td className={numberValue(movement.quantity_delta) < 0 ? "number-negative" : "number-positive"}>{numberValue(movement.quantity_delta) > 0 ? "+" : ""}{quantity(movement.quantity_delta)}</td>
        <td>{quantity(movement.balance_after)}</td><td>{movement.reference || "—"}</td><td>{movement.actor_name}</td><td>{dateTimeLabel(movement.created_at)}</td>
      </tr>)}</tbody>
    </TableCard>
  </>;
}

function LoginPage({ onLogin }: { onLogin: (username: string, password: string) => Promise<void> }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try { await onLogin(username, password); }
    catch (reason) { setError(messageFromError(reason)); }
    finally { setBusy(false); }
  };
  return <main className="login-screen">
    <div className="login-brand"><div className="brand-mark"><Boxes size={22} /></div><span>yardstock</span></div>
    <section className="login-card">
      <div className="login-eyebrow">INVENTORY OPERATIONS</div>
      <h1>Welcome back.</h1>
      <p>Sign in to manage products, stock and branch operations.</p>
      <form onSubmit={submit} className="login-form">
        <Field label="Username"><Input autoComplete="username" required value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Enter your username" /></Field>
        <Field label="Password"><Input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" /></Field>
        {error && <div className="inline-error"><CircleAlert size={15} />{error}</div>}
        <Button type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"} <ArrowUpRight size={16} /></Button>
      </form>
      <div className="login-footnote"><ShieldCheck size={15} /> Secure access powered by your organization account</div>
    </section>
    <div className="login-caption">Multi-location inventory, without the guesswork.</div>
  </main>;
}

function NavItem({ icon: Icon, label, active, onClick }: {
  icon: typeof Boxes; label: string; active: boolean; onClick: () => void;
}) {
  return <button className={"nav-item" + (active ? " nav-item-active" : "")} onClick={onClick}>
    <Icon size={17} strokeWidth={1.9} /><span>{label}</span>{active && <span className="nav-active-indicator" />}
  </button>;
}

function App() {
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem("yardstock.token"));
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [membershipLoading, setMembershipLoading] = useState(false);
  const [organizationId, setOrganizationId] = useState<string>("");
  const [data, setData] = useState<InventoryData>(EMPTY_DATA);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState<ToastState>(null);
  const [page, setPage] = useState<PageKey>("overview");
  const [locationFilter, setLocationFilter] = useState("all");
  const [globalSearch, setGlobalSearch] = useState("");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const notify = useCallback<Notify>((message, tone = "success") => {
    setToast({ message, tone });
    window.setTimeout(() => setToast(null), 4200);
  }, []);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  const doLogin = useCallback(async (username: string, password: string) => {
    const authToken = await login(username, password);
    sessionStorage.setItem("yardstock.token", authToken);
    setToken(authToken);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem("yardstock.token");
    localStorage.removeItem("yardstock.organization");
    setToken(null);
    setMemberships([]);
    setOrganizationId("");
    setData(EMPTY_DATA);
    setPage("overview");
  }, []);

  useEffect(() => {
    if (!token) {
      setMembershipLoading(false);
      return;
    }
    let active = true;
    setMembershipLoading(true);
    apiList<OrganizationMembership>("/api/v2/operations/organizations/", token)
      .then((rows) => {
        if (!active) return;
        setMemberships(rows);
        const saved = localStorage.getItem("yardstock.organization");
        const preferred = rows.find((row) => String(row.organization_id) === saved);
        setOrganizationId(String((preferred || rows[0])?.organization_id || ""));
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) logout();
        else notify(messageFromError(error), "error");
      })
      .finally(() => {
        if (active) setMembershipLoading(false);
      });
    return () => { active = false; };
  }, [token, logout, notify]);

  useEffect(() => {
    if (!token || !organizationId) {
      setData(EMPTY_DATA);
      return;
    }
    let active = true;
    setLoading(true);
    setLoadError("");
    const context = { token, organizationId: Number(organizationId) };
    Promise.all([
      apiList<Location>(API + "/locations/", context.token, context.organizationId),
      apiList<Product>(API + "/products/", context.token, context.organizationId),
      apiList<Category>(API + "/categories/", context.token, context.organizationId),
      apiList<UnitOfMeasure>(API + "/units/", context.token, context.organizationId),
      apiList<Supplier>(API + "/suppliers/", context.token, context.organizationId),
      apiList<StockBalance>(API + "/stock/", context.token, context.organizationId),
      apiList<StockMovement>(API + "/movements/", context.token, context.organizationId),
      apiList<PurchaseOrder>(API + "/purchase-orders/", context.token, context.organizationId),
      apiList<PurchaseReceipt>(API + "/purchase-receipts/", context.token, context.organizationId),
      apiList<StockTransfer>(API + "/transfers/", context.token, context.organizationId),
      apiList<StockAdjustment>(API + "/adjustments/", context.token, context.organizationId),
      apiList<Sale>(API + "/sales/", context.token, context.organizationId),
      apiList<OpeningStockImport>(API + "/opening-stock-imports/", context.token, context.organizationId),
    ]).then(([
      locations, rawProducts, categories, units, suppliers, rawStock, rawMovements,
      rawPurchaseOrders, purchaseReceipts, rawTransfers, rawAdjustments, rawSales, openingStockImports,
    ]) => {
      if (!active) return;
      const products = rawProducts.map((product) => ({
        ...product,
        category_name: categories.find((item) => item.id === product.category)?.name || "",
        unit_name: units.find((item) => item.id === product.unit)?.name || "",
        unit_symbol: units.find((item) => item.id === product.unit)?.symbol || "",
      }));
      const productById = new Map(products.map((product) => [product.id, product]));
      const locationById = new Map(locations.map((location) => [location.id, location]));
      const stock = rawStock.map((row) => {
        const product = productById.get(row.product);
        return {
          ...row,
          product_name: product?.name || `Product #${row.product}`,
          sku: product?.sku || "",
          unit_symbol: product?.unit_symbol || "",
          reorder_level: product?.reorder_level || "0",
          location_name: locationById.get(row.location)?.name || `Location #${row.location}`,
          is_low_stock: Number(row.quantity) <= Number(product?.reorder_level || 0),
        };
      });
      const movements = rawMovements.map((row) => {
        const product = productById.get(row.product);
        return {
          ...row,
          product_name: product?.name || `Product #${row.product}`,
          sku: product?.sku || "",
          location_name: locationById.get(row.location)?.name || `Location #${row.location}`,
          actor_name: `User #${row.created_by}`,
        };
      });
      const purchaseOrders = rawPurchaseOrders.map((order) => ({
        ...order,
        lines: order.lines.map((line) => ({
          ...line,
          unit_symbol: productById.get(line.product)?.unit_symbol || "",
        })),
      }));
      const transfers = rawTransfers.map((transfer) => ({
        ...transfer,
        lines: transfer.lines.map((line) => ({
          ...line,
          in_transit_quantity: transfer.status === "DISPATCHED" ? line.quantity : "0",
          discrepancy_quantity: line.received_quantity == null
            ? "0"
            : String(Math.max(0, Number(line.quantity) - Number(line.received_quantity))),
        })),
      }));
      const adjustments = rawAdjustments.map((adjustment) => ({
        ...adjustment,
        location_name: locationById.get(adjustment.location)?.name || `Location #${adjustment.location}`,
        created_by_name: `User #${adjustment.requested_by}`,
        reviewed_by_name: adjustment.reviewed_by ? `User #${adjustment.reviewed_by}` : "—",
      }));
      const sales = rawSales.map((sale) => ({
        ...sale,
        location_name: locationById.get(sale.location)?.name || `Location #${sale.location}`,
        created_by_name: `User #${sale.created_by}`,
        lines: sale.lines.map((line) => ({
          ...line,
          unit_symbol: productById.get(line.product)?.unit_symbol || "",
        })),
        total: sale.lines.reduce(
          (sum, line) => sum + Number(line.quantity) * Number(line.unit_price), 0,
        ),
      }));
      setData({
        locations, products, categories, units, suppliers, stock, movements,
        purchaseOrders, purchaseReceipts, transfers, adjustments, sales, openingStockImports,
      });
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 401) logout();
      else setLoadError(messageFromError(error));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [token, organizationId, reloadKey, logout]);

  const organization = memberships.find((row) => String(row.organization_id) === organizationId);
  const role = organization?.role || "AUDITOR";
  const api = useMemo(() => token && organizationId
    ? createRequestContext(token, Number(organizationId)) : null, [token, organizationId]);

  const navGroups = [
    { title: "Workspace", items: [
      { key: "overview" as PageKey, label: "Overview", icon: LayoutDashboard },
      { key: "inventory" as PageKey, label: "Inventory", icon: Boxes },
      { key: "purchase-orders" as PageKey, label: "Purchase orders", icon: ShoppingCart },
      { key: "transfers" as PageKey, label: "Stock transfers", icon: ArrowLeftRight },
      { key: "sales" as PageKey, label: "Sales", icon: FileText },
    ] },
    { title: "Manage", items: [
      { key: "suppliers" as PageKey, label: "Suppliers", icon: Truck },
      { key: "catalogue" as PageKey, label: "Catalogue", icon: Tags },
      { key: "adjustments" as PageKey, label: "Adjustments", icon: SlidersHorizontal },
      { key: "locations" as PageKey, label: "Locations", icon: Warehouse },
    ] },
    { title: "Insights", items: [
      { key: "movements" as PageKey, label: "Stock ledger", icon: History },
    ] },
  ];

  const titleMap: Record<PageKey, string> = {
    overview: "Overview", inventory: "Inventory", "purchase-orders": "Purchase orders",
    transfers: "Stock transfers", sales: "Sales", suppliers: "Suppliers",
    catalogue: "Catalogue", adjustments: "Stock adjustments", locations: "Locations",
    movements: "Stock ledger",
  };

  if (!token) return <LoginPage onLogin={doLogin} />;

  if (membershipLoading) {
    return <div className="center-state"><div className="brand-mark"><Boxes size={22} /></div>
      <h1>Loading your workspace</h1><p>Retrieving the organizations and branches available to this account.</p></div>;
  }

  if (!memberships.length && !organizationId) {
    return <div className="center-state"><div className="brand-mark"><Boxes size={22} /></div>
      <h1>No organization access</h1><p>Your account is authenticated, but it is not a member of an active inventory organization.</p>
      <p>Ask an administrator to create the organization membership and assign your branch locations.</p>
      <Button variant="secondary" onClick={logout}><LogOut size={16} /> Sign out</Button>
    </div>;
  }

  const activeBranch = locationFilter === "all"
    ? "All accessible branches"
    : data.locations.find((location) => String(location.id) === locationFilter)?.name || "Select branch";

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="mobile-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation" />}
      <aside className={"sidebar" + (mobileNavOpen ? " sidebar-open" : "")}>
        <div className="sidebar-brand">
          <div className="brand-mark"><Boxes size={21} /></div>
          <div><strong>yardstock</strong><span>INVENTORY OPERATIONS</span></div>
          <button className="mobile-close icon-button" onClick={() => setMobileNavOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>
        <div className="organization-chip"><div className="org-avatar"><Building2 size={15} /></div>
          <div><strong>{organization?.organization_name || "Loading organization"}</strong><span>{titleCase(role)}</span></div>
          <ChevronDown size={15} />
        </div>
        <nav className="side-nav">
          {navGroups.map((group) => <div className="nav-group" key={group.title}>
            <div className="nav-group-label">{group.title}</div>
            {group.items.map((item) => <NavItem key={item.key} icon={item.icon} label={item.label}
              active={page === item.key} onClick={() => { setPage(item.key); setMobileNavOpen(false); }} />)}
          </div>)}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><div className="help-icon"><ShieldCheck size={16} /></div>
            <div><strong>Stock is protected</strong><span>Every posted change is logged.</span></div></div>
          <button className="profile-row" onClick={logout}>
            <div className="profile-avatar">{(organization?.organization_name || "U").slice(0, 1).toUpperCase()}</div>
            <div className="profile-details"><strong>Signed-in user</strong><span>{titleCase(role)}</span></div>
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-toggle icon-button" onClick={() => setMobileNavOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
            <div className="topbar-breadcrumb"><span>Yardstock</span><span className="breadcrumb-slash">/</span><strong>{titleMap[page]}</strong></div>
          </div>
          <div className="topbar-right">
            {memberships.length > 1 && <label className="organization-select">
              <Building2 size={15} />
              <select value={organizationId} onChange={(event) => {
                const next = event.target.value;
                setOrganizationId(next);
                localStorage.setItem("yardstock.organization", next);
                setLocationFilter("all");
              }} aria-label="Select organization">
                {memberships.map((membership) => <option key={membership.organization_id} value={membership.organization_id}>{membership.organization_name}</option>)}
              </select><ChevronDown size={13} />
            </label>}
            <label className="global-search"><Search size={16} />
              <input value={globalSearch} onChange={(e) => setGlobalSearch(e.target.value)} placeholder="Search this view…" />
              <kbd>⌘ K</kbd>
            </label>
            <label className="branch-select"><Warehouse size={15} />
              <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} aria-label="Filter by branch">
                <option value="all">All branches</option>
                {data.locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
              </select><ChevronDown size={13} />
            </label>
          </div>
        </header>

        <main className="main-content">
          {loadError && <div className="load-error"><CircleAlert size={17} /><span>{loadError}</span>
            <Button size="small" variant="secondary" onClick={refresh}>Retry</Button></div>}
          {loading && <div className="loading-bar"><span /></div>}
          {!api ? <div className="center-state"><h2>Select an organization</h2></div> : (
            <>
              {page === "overview" && <OverviewPage data={data} locationFilter={locationFilter} role={role} onNavigate={setPage} />}
              {page === "inventory" && <InventoryPage api={api} data={data} locationFilter={locationFilter} role={role} refresh={refresh} notify={notify} search={globalSearch} />}
              {page === "purchase-orders" && <PurchaseOrdersPage api={api} data={data} role={role} refresh={refresh} notify={notify} locationFilter={locationFilter} />}
              {page === "transfers" && <TransfersPage api={api} data={data} role={role} refresh={refresh} notify={notify} locationFilter={locationFilter} />}
              {page === "sales" && <SalesPage api={api} data={data} role={role} refresh={refresh} notify={notify} locationFilter={locationFilter} />}
              {page === "suppliers" && <SuppliersPage api={api} data={data} role={role} refresh={refresh} notify={notify} search={globalSearch} />}
              {page === "catalogue" && <CataloguePage api={api} data={data} role={role} refresh={refresh} notify={notify} />}
              {page === "adjustments" && <AdjustmentsPage api={api} data={data} role={role} refresh={refresh} notify={notify} locationFilter={locationFilter} />}
              {page === "locations" && <LocationsPage data={data} />}
              {page === "movements" && <MovementsPage data={data} locationFilter={locationFilter} />}
              <footer className="app-footer"><span>Yardstock Inventory Operations</span><span>{activeBranch} · {titleCase(role)}</span></footer>
            </>
          )}
        </main>
      </div>
      {toast && <div className={"toast toast-" + toast.tone}><span>{toast.tone === "success" ? <Check size={16} /> : <CircleAlert size={16} />}</span>{toast.message}</div>}
    </div>
  );
}

export default App;
