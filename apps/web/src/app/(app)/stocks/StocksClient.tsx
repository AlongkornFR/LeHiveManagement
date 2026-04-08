'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  Bell,
  Check,
  ChevronDown,
  ClipboardList,
  PackagePlus,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import type { Profile } from '@/types'
import type { StockAlert, StockProduct } from './page'

// ─── Constants ───────────────────────────────────────────────────────────────

const CATEGORIES = [
  'spiritueux',
  'sirops_cocktails',
  'bieres',
  'vins',
  'champagnes',
  'softs',
  'consommables',
] as const

type Category = (typeof CATEGORIES)[number]

const CATEGORY_LABELS: Record<Category, string> = {
  spiritueux: 'Spiritueux',
  sirops_cocktails: 'Sirops & Cocktails',
  bieres: 'Bières',
  vins: 'Vins',
  champagnes: 'Champagnes',
  softs: 'Softs',
  consommables: 'Consommables',
}

const INPUT_CLASS =
  'w-full px-3 py-2.5 rounded-xl text-sm bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors'

const LABEL_CLASS =
  'text-xs font-medium text-[var(--muted-foreground)] uppercase tracking-wide'

type Tab = 'vue' | 'commander' | 'inventaire'

// ─── Props ────────────────────────────────────────────────────────────────────

type Props = {
  products: StockProduct[]
  alerts: StockAlert[]
  currentUserId: string
  currentProfile: Profile | null
}

// ─── New product form ─────────────────────────────────────────────────────────

type NewProductForm = {
  name: string
  category: Category
  domain: 'boissons' | 'vins'
  unit: string
  min_stock: string
  bottle_size: string
  supplier: string
}

const EMPTY_PRODUCT_FORM: NewProductForm = {
  name: '',
  category: 'spiritueux',
  domain: 'boissons',
  unit: 'bouteille',
  min_stock: '0',
  bottle_size: '',
  supplier: '',
}

// ─── Order state ──────────────────────────────────────────────────────────────

type OrderEntry = {
  product_id: string
  quantity_needed: string
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function StocksClient({
  products: initialProducts,
  alerts: initialAlerts,
  currentUserId,
  currentProfile,
}: Props) {
  const router = useRouter()
  const supabase = createClient()
  const [, startTransition] = useTransition()

  const role = currentProfile?.role ?? 'staff'
  const domain = currentProfile?.stock_domain ?? null

  // ── Tab ──
  const [tab, setTab] = useState<Tab>('vue')

  // ── Products & alerts (optimistic) ──
  const [products, setProducts] = useState<StockProduct[]>(initialProducts)
  const [alerts, setAlerts] = useState<StockAlert[]>(initialAlerts)

  // Keep in sync with server data on refresh
  useEffect(() => { setProducts(initialProducts) }, [initialProducts])
  useEffect(() => { setAlerts(initialAlerts) }, [initialAlerts])

  // ── Vue mode state ──
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<Category | null>(null)
  const [editProduct, setEditProduct] = useState<StockProduct | null>(null)
  const [editStock, setEditStock] = useState('')
  const [editSheetOpen, setEditSheetOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  // Alert inline form
  const [alertProductId, setAlertProductId] = useState<string | null>(null)
  const [alertMessage, setAlertMessage] = useState('')
  const [sendingAlert, setSendingAlert] = useState(false)

  // Add product sheet
  const [addSheetOpen, setAddSheetOpen] = useState(false)
  const [newProductForm, setNewProductForm] = useState<NewProductForm>(EMPTY_PRODUCT_FORM)
  const [addingSaving, setAddingSaving] = useState(false)

  // Delete confirm
  const [deleteId, setDeleteId] = useState<string | null>(null)

  // ── Commander mode ──
  const [orderEntries, setOrderEntries] = useState<OrderEntry[]>([])
  const [existingOrders, setExistingOrders] = useState<Record<string, { quantity_needed: number; status: string; delivery_date: string | null }>>({})
  const [orderSaving, setOrderSaving] = useState(false)
  const [ordersLoaded, setOrdersLoaded] = useState(false)

  // ── Inventaire mode ──
  const [inventoryValues, setInventoryValues] = useState<Record<string, string>>({})
  const [savedInputs, setSavedInputs] = useState<Set<string>>(new Set())
  const [savingInputId, setSavingInputId] = useState<string | null>(null)
  const inventoryRefs = useRef<Record<string, HTMLInputElement | null>>({})

  // ─── Derived data ──────────────────────────────────────────────────────────

  // Filtered by domain for responsable
  const visibleProducts = products.filter((p) => {
    if (role === 'responsable' && domain) return p.domain === domain
    return true
  })

  // Search + category filter
  const filteredProducts = visibleProducts.filter((p) => {
    const matchSearch = search.trim() === '' || p.name.toLowerCase().includes(search.toLowerCase())
    const matchCat = activeCategory === null || p.category === activeCategory
    return matchSearch && matchCat
  })

  // Category counts
  const categoryCounts = CATEGORIES.reduce<Record<string, number>>((acc, cat) => {
    acc[cat] = visibleProducts.filter((p) => p.category === cat).length
    return acc
  }, {})

  // Group by category
  const groupedByCategory = CATEGORIES.reduce<Record<string, StockProduct[]>>((acc, cat) => {
    const ps = filteredProducts.filter((p) => p.category === cat)
    if (ps.length > 0) acc[cat] = ps
    return acc
  }, {})

  // ── Low stock products for Commander ──
  const commanderProducts = (() => {
    const base = visibleProducts
    const low = base.filter((p) => p.current_stock <= p.min_stock)
    const rest = base.filter((p) => p.current_stock > p.min_stock)
    return [...low, ...rest]
  })()

  // ── Inventaire products ──
  const inventaireProducts = visibleProducts

  // ─── Load existing orders when switching to Commander ────────────────────

  useEffect(() => {
    if (tab !== 'commander') return
    if (ordersLoaded) return

    async function loadOrders() {
      const { data } = await supabase
        .from('stock_orders')
        .select('*')
        .in('status', ['pending', 'ordered'])

      if (data) {
        const map: Record<string, { quantity_needed: number; status: string; delivery_date: string | null }> = {}
        const entries: OrderEntry[] = []

        for (const o of data) {
          map[o.product_id] = {
            quantity_needed: o.quantity_needed,
            status: o.status,
            delivery_date: o.delivery_date ?? null,
          }
          if (o.status === 'pending') {
            entries.push({ product_id: o.product_id, quantity_needed: String(o.quantity_needed) })
          }
        }

        setExistingOrders(map)
        setOrderEntries(entries)
      }
      setOrdersLoaded(true)
    }

    loadOrders()
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Initialize inventory values ─────────────────────────────────────────

  useEffect(() => {
    if (tab !== 'inventaire') return
    setInventoryValues((prev) => {
      const next = { ...prev }
      for (const p of inventaireProducts) {
        if (!(p.id in next)) {
          next[p.id] = String(p.current_stock)
        }
      }
      return next
    })
  }, [tab, inventaireProducts.length]) // eslint-disable-line react-hooks/exhaustive-deps

  // ─── VUE: Open edit sheet ─────────────────────────────────────────────────

  function openEditSheet(p: StockProduct) {
    if (role === 'staff') return
    if (role === 'responsable' && p.domain !== domain) return
    setEditProduct(p)
    setEditStock(String(p.current_stock))
    setEditSheetOpen(true)
  }

  // ─── VUE: Save stock ──────────────────────────────────────────────────────

  async function handleSaveStock() {
    if (!editProduct) return
    setSaving(true)

    const newVal = parseFloat(editStock)
    if (isNaN(newVal)) { setSaving(false); return }

    // Optimistic update
    setProducts((prev) =>
      prev.map((p) => p.id === editProduct.id ? { ...p, current_stock: newVal } : p)
    )

    await supabase
      .from('stock_products')
      .update({ current_stock: newVal })
      .eq('id', editProduct.id)

    await supabase.from('stock_movements').insert({
      product_id: editProduct.id,
      type: 'adjustment',
      quantity: newVal - editProduct.current_stock,
      level: newVal,
      note: 'Ajustement manuel',
      created_by: currentUserId,
    })

    setSaving(false)
    setEditSheetOpen(false)
    startTransition(() => router.refresh())
  }

  // ─── VUE: Delete product ──────────────────────────────────────────────────

  async function handleDelete(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id))
    await supabase.from('stock_products').delete().eq('id', id)
    setDeleteId(null)
    setEditSheetOpen(false)
    startTransition(() => router.refresh())
  }

  // ─── VUE: Send alert ─────────────────────────────────────────────────────

  async function handleSendAlert(productId: string) {
    if (!alertMessage.trim()) return
    setSendingAlert(true)

    const { data } = await supabase
      .from('stock_alerts')
      .insert({
        product_id: productId,
        message: alertMessage.trim(),
        created_by: currentUserId,
        acknowledged: false,
      })
      .select('*, profiles(name)')
      .single()

    if (data) {
      setAlerts((prev) => [data as StockAlert, ...prev])
    }

    setSendingAlert(false)
    setAlertProductId(null)
    setAlertMessage('')
    startTransition(() => router.refresh())
  }

  // ─── VUE: Acknowledge alert ───────────────────────────────────────────────

  async function handleAcknowledge(alertId: string) {
    setAlerts((prev) => prev.filter((a) => a.id !== alertId))
    await supabase
      .from('stock_alerts')
      .update({ acknowledged: true })
      .eq('id', alertId)
    startTransition(() => router.refresh())
  }

  // ─── VUE: Add product ─────────────────────────────────────────────────────

  async function handleAddProduct() {
    if (!newProductForm.name.trim()) return
    setAddingSaving(true)

    const { data } = await supabase
      .from('stock_products')
      .insert({
        name: newProductForm.name.trim(),
        category: newProductForm.category,
        domain: newProductForm.domain,
        unit: newProductForm.unit.trim() || 'bouteille',
        min_stock: parseFloat(newProductForm.min_stock) || 0,
        current_stock: 0,
        bottle_size: newProductForm.bottle_size.trim() || null,
        supplier: newProductForm.supplier.trim() || null,
      })
      .select()
      .single()

    if (data) {
      setProducts((prev) => [...prev, data as StockProduct])
    }

    setAddingSaving(false)
    setAddSheetOpen(false)
    setNewProductForm(EMPTY_PRODUCT_FORM)
    startTransition(() => router.refresh())
  }

  // ─── COMMANDER: Validate orders ───────────────────────────────────────────

  async function handleValidateOrders() {
    setOrderSaving(true)

    const toInsert = orderEntries.filter((e) => e.quantity_needed.trim() !== '' && parseFloat(e.quantity_needed) > 0)

    for (const entry of toInsert) {
      const qty = parseFloat(entry.quantity_needed)
      const existing = existingOrders[entry.product_id]

      if (existing && existing.status === 'pending') {
        await supabase
          .from('stock_orders')
          .update({ quantity_needed: qty })
          .eq('product_id', entry.product_id)
          .eq('status', 'pending')
      } else {
        await supabase.from('stock_orders').insert({
          product_id: entry.product_id,
          quantity_needed: qty,
          status: 'pending',
          created_by: currentUserId,
        })
      }
    }

    setOrderSaving(false)
    setOrdersLoaded(false)
    startTransition(() => router.refresh())
  }

  function getOrderEntry(productId: string): string {
    return orderEntries.find((e) => e.product_id === productId)?.quantity_needed ?? ''
  }

  function setOrderEntry(productId: string, value: string) {
    setOrderEntries((prev) => {
      const existing = prev.find((e) => e.product_id === productId)
      if (existing) {
        return prev.map((e) => e.product_id === productId ? { ...e, quantity_needed: value } : e)
      }
      return [...prev, { product_id: productId, quantity_needed: value }]
    })
  }

  // ─── INVENTAIRE: Save individual value ───────────────────────────────────

  const handleInventaireSave = useCallback(async (p: StockProduct) => {
    const rawVal = inventoryValues[p.id]
    if (rawVal === undefined) return
    const newVal = parseFloat(rawVal)
    if (isNaN(newVal)) return

    setSavingInputId(p.id)

    // Optimistic
    setProducts((prev) =>
      prev.map((prod) => prod.id === p.id ? { ...prod, current_stock: newVal } : prod)
    )

    await supabase
      .from('stock_products')
      .update({ current_stock: newVal })
      .eq('id', p.id)

    await supabase.from('stock_movements').insert({
      product_id: p.id,
      type: 'inventory',
      quantity: newVal - p.current_stock,
      level: newVal,
      note: 'Inventaire',
      created_by: currentUserId,
    })

    setSavedInputs((prev) => new Set(prev).add(p.id))
    setSavingInputId(null)

    // Remove green flash after 2s
    setTimeout(() => {
      setSavedInputs((prev) => {
        const next = new Set(prev)
        next.delete(p.id)
        return next
      })
    }, 2000)

    startTransition(() => router.refresh())
  }, [inventoryValues, currentUserId]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleInventaireKeyDown(
    e: React.KeyboardEvent<HTMLInputElement>,
    currentId: string,
    allProducts: StockProduct[],
    product: StockProduct
  ) {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleInventaireSave(product)
      const idx = allProducts.findIndex((p) => p.id === currentId)
      if (idx !== -1 && idx + 1 < allProducts.length) {
        const nextId = allProducts[idx + 1].id
        inventoryRefs.current[nextId]?.focus()
      }
    }
  }

  const inventoriedCount = inventaireProducts.filter((p) => savedInputs.has(p.id)).length

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="relative min-h-dvh">
      <div className="ambient-orb" />

      <div className="relative z-10 max-w-lg mx-auto px-4 pt-6 pb-28 space-y-5">

        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">Stocks</h1>
          {role === 'patron' && tab === 'vue' && (
            <button
              onClick={() => setAddSheetOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              <Plus size={15} />
              Produit
            </button>
          )}
        </div>

        {/* Tab bar */}
        <div className="flex gap-1.5 p-1 rounded-2xl bg-[rgba(255,240,220,0.04)] border border-[rgba(255,240,220,0.06)]">
          {([
            ['vue', 'Vue', PackagePlus],
            ['commander', 'Commander', ShoppingCart],
            ['inventaire', 'Inventaire', ClipboardList],
          ] as const).map(([value, label, Icon]) => (
            <button
              key={value}
              onClick={() => setTab(value)}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-medium transition-all duration-150"
              style={
                tab === value
                  ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                  : { color: 'var(--muted-foreground)' }
              }
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB: VUE                                                          */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {tab === 'vue' && (
          <motion.div
            key="vue"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Search */}
            <div className="relative">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher un produit…"
                className={INPUT_CLASS + ' pl-9'}
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Category pills */}
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
              <button
                onClick={() => setActiveCategory(null)}
                className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-150"
                style={
                  activeCategory === null
                    ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                    : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                }
              >
                Tout
              </button>
              {CATEGORIES.filter((c) => categoryCounts[c] > 0).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat === activeCategory ? null : cat)}
                  className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-150"
                  style={
                    activeCategory === cat
                      ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                      : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                  }
                >
                  {CATEGORY_LABELS[cat]}
                  <span
                    className="text-[10px] px-1.5 py-0.5 rounded-full"
                    style={
                      activeCategory === cat
                        ? { background: 'rgba(0,0,0,0.2)' }
                        : { background: 'rgba(255,240,220,0.08)' }
                    }
                  >
                    {categoryCounts[cat]}
                  </span>
                </button>
              ))}
            </div>

            {/* Product groups */}
            {Object.keys(groupedByCategory).length === 0 ? (
              <div className="glass-card px-4 py-10 text-center">
                <PackagePlus size={20} className="mx-auto mb-3 text-[var(--muted-foreground)]" />
                <p className="text-sm text-[var(--muted-foreground)]">Aucun produit trouvé</p>
              </div>
            ) : (
              Object.entries(groupedByCategory).map(([cat, ps]) => (
                <div key={cat} className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-widest font-semibold text-[var(--muted-foreground)] px-1">
                    {CATEGORY_LABELS[cat as Category]}
                  </p>
                  <div className="space-y-1.5">
                    {ps.map((p) => {
                      const isLow = p.current_stock <= p.min_stock
                      const canEdit = role === 'patron' || (role === 'responsable' && p.domain === domain)
                      const canAlert = role !== 'patron' || role === 'patron'
                      const showingAlert = alertProductId === p.id

                      return (
                        <motion.div key={p.id} layout className="glass-card overflow-hidden">
                          <div className="px-4 py-3 flex items-center gap-3">
                            {/* Main info */}
                            <button
                              className="flex-1 text-left min-w-0"
                              onClick={() => canEdit ? openEditSheet(p) : undefined}
                              disabled={!canEdit}
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm truncate">{p.name}</span>
                                {isLow && (
                                  <AlertTriangle size={13} className="shrink-0 text-amber-400" />
                                )}
                              </div>
                              <p
                                className="text-xs font-mono mt-0.5"
                                style={{ color: isLow ? '#f59e0b' : 'var(--muted-foreground)' }}
                              >
                                {p.current_stock} {p.unit}
                                {p.min_stock > 0 && (
                                  <span className="text-[10px] ml-1.5 opacity-60">
                                    min {p.min_stock}
                                  </span>
                                )}
                              </p>
                            </button>

                            {/* Alert button */}
                            {canAlert && (
                              <button
                                onClick={() => {
                                  if (alertProductId === p.id) {
                                    setAlertProductId(null)
                                    setAlertMessage('')
                                  } else {
                                    setAlertProductId(p.id)
                                    setAlertMessage('')
                                  }
                                }}
                                className="shrink-0 w-8 h-8 rounded-xl flex items-center justify-center transition-colors"
                                style={
                                  showingAlert
                                    ? { background: 'rgba(251,191,36,0.2)', color: '#f59e0b' }
                                    : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                                }
                                title="Envoyer une alerte"
                              >
                                <Bell size={13} />
                              </button>
                            )}

                            {/* Trash (patron only) */}
                            {role === 'patron' && (
                              <button
                                onClick={() => setDeleteId(p.id)}
                                className="shrink-0 w-8 h-8 rounded-xl flex items-center justify-center bg-[rgba(224,82,82,0.08)] text-red-400 hover:bg-[rgba(224,82,82,0.2)] transition-colors"
                                title="Supprimer"
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>

                          {/* Inline alert form */}
                          <AnimatePresence>
                            {showingAlert && (
                              <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                className="overflow-hidden"
                              >
                                <div className="px-4 pb-3 pt-0 border-t border-[rgba(255,240,220,0.06)] space-y-2">
                                  <p className="text-[10px] text-amber-400 uppercase tracking-wide pt-2">Alerte stock</p>
                                  <div className="flex gap-2">
                                    <input
                                      type="text"
                                      value={alertMessage}
                                      onChange={(e) => setAlertMessage(e.target.value)}
                                      placeholder="Message d'alerte…"
                                      className={INPUT_CLASS + ' flex-1'}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') handleSendAlert(p.id)
                                      }}
                                      autoFocus
                                    />
                                    <button
                                      onClick={() => handleSendAlert(p.id)}
                                      disabled={sendingAlert || !alertMessage.trim()}
                                      className="shrink-0 px-3 py-2 rounded-xl text-sm font-medium disabled:opacity-40"
                                      style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                                    >
                                      {sendingAlert ? '…' : 'Envoyer'}
                                    </button>
                                  </div>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      )
                    })}
                  </div>
                </div>
              ))
            )}

            {/* Unacknowledged alerts */}
            {alerts.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-[10px] uppercase tracking-widest font-semibold text-amber-400 px-1">
                  Alertes en attente ({alerts.length})
                </p>
                <div className="space-y-1.5">
                  {alerts.map((alert) => {
                    const product = products.find((p) => p.id === alert.product_id)
                    const canAck = role === 'patron' || role === 'responsable'

                    return (
                      <motion.div
                        key={alert.id}
                        layout
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0 }}
                        className="glass-card px-4 py-3 flex items-start gap-3"
                        style={{ borderColor: 'rgba(251,191,36,0.2)' }}
                      >
                        <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{product?.name ?? 'Produit inconnu'}</p>
                          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">{alert.message}</p>
                          {alert.profiles && (
                            <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5 opacity-60">
                              par {alert.profiles.name}
                            </p>
                          )}
                        </div>
                        {canAck && (
                          <button
                            onClick={() => handleAcknowledge(alert.id)}
                            className="shrink-0 w-7 h-7 rounded-lg flex items-center justify-center bg-[rgba(123,163,122,0.15)] text-[var(--primary)] hover:bg-[rgba(123,163,122,0.3)] transition-colors"
                            title="Marquer comme traité"
                          >
                            <Check size={12} />
                          </button>
                        )}
                      </motion.div>
                    )
                  })}
                </div>
              </div>
            )}
          </motion.div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB: COMMANDER                                                    */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {tab === 'commander' && (
          <motion.div
            key="commander"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {!ordersLoaded ? (
              <div className="glass-card px-4 py-8 text-center">
                <p className="text-sm text-[var(--muted-foreground)]">Chargement…</p>
              </div>
            ) : (
              <>
                {/* Low stock products */}
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-widest font-semibold text-[var(--muted-foreground)] px-1">
                    Quantités à commander
                  </p>
                  <div className="space-y-1.5">
                    {commanderProducts.map((p) => {
                      const isLow = p.current_stock <= p.min_stock
                      const ordered = existingOrders[p.id]
                      const isOrdered = ordered?.status === 'ordered'

                      return (
                        <div key={p.id} className="glass-card px-4 py-3 flex items-center gap-3"
                          style={isOrdered ? { borderColor: 'rgba(123,163,122,0.25)' } : undefined}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm truncate">{p.name}</span>
                              {isLow && <AlertTriangle size={12} className="shrink-0 text-amber-400" />}
                              {isOrdered && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[rgba(123,163,122,0.15)] text-[var(--primary)] shrink-0">
                                  Commandé
                                </span>
                              )}
                            </div>
                            <p
                              className="text-xs font-mono mt-0.5"
                              style={{ color: isLow ? '#f59e0b' : 'var(--muted-foreground)' }}
                            >
                              {p.current_stock} / {p.min_stock} {p.unit}
                            </p>
                            {isOrdered && ordered?.delivery_date && (
                              <p className="text-[10px] text-[var(--primary)] mt-0.5">
                                Livraison: {ordered.delivery_date}
                              </p>
                            )}
                          </div>
                          {!isOrdered && (
                            <input
                              type="number"
                              min="0"
                              step="1"
                              value={getOrderEntry(p.id)}
                              onChange={(e) => setOrderEntry(p.id, e.target.value)}
                              placeholder="Qté"
                              className="w-20 px-2.5 py-2 rounded-xl text-sm text-right bg-[rgba(255,240,220,0.06)] border border-[rgba(255,240,220,0.08)] focus:outline-none focus:border-[var(--primary)] transition-colors"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Validate button */}
                {(role === 'patron' || role === 'responsable') && (
                  <button
                    onClick={handleValidateOrders}
                    disabled={orderSaving || orderEntries.filter((e) => e.quantity_needed.trim() !== '' && parseFloat(e.quantity_needed) > 0).length === 0}
                    className="w-full py-3 rounded-xl text-sm font-semibold transition-opacity disabled:opacity-40"
                    style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                  >
                    {orderSaving ? 'Enregistrement…' : 'Valider la commande'}
                  </button>
                )}
              </>
            )}
          </motion.div>
        )}

        {/* ═══════════════════════════════════════════════════════════════════ */}
        {/* TAB: INVENTAIRE                                                   */}
        {/* ═══════════════════════════════════════════════════════════════════ */}
        {tab === 'inventaire' && (
          <motion.div
            key="inventaire"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {/* Progress */}
            <div className="glass-card px-4 py-3 flex items-center justify-between">
              <p className="text-sm text-[var(--muted-foreground)]">Progression</p>
              <p className="text-sm font-semibold">
                <span style={{ color: 'var(--primary)' }}>{inventoriedCount}</span>
                <span className="text-[var(--muted-foreground)]"> / {inventaireProducts.length} produits</span>
              </p>
            </div>

            {/* Product list */}
            <div className="space-y-1.5">
              {inventaireProducts.map((p, idx) => {
                const isSaved = savedInputs.has(p.id)
                const isSaving = savingInputId === p.id
                const val = inventoryValues[p.id] ?? String(p.current_stock)
                const hasChanged = parseFloat(val) !== p.current_stock

                return (
                  <div
                    key={p.id}
                    className="glass-card px-4 py-3 flex items-center gap-3 transition-all duration-300"
                    style={isSaved ? { borderColor: 'rgba(123,163,122,0.4)' } : undefined}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{p.name}</p>
                      <p className="text-[10px] text-[var(--muted-foreground)] mt-0.5 uppercase tracking-wide">
                        {CATEGORY_LABELS[p.category as Category] ?? p.category}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={val}
                        onChange={(e) => {
                          setInventoryValues((prev) => ({ ...prev, [p.id]: e.target.value }))
                          setSavedInputs((prev) => {
                            const next = new Set(prev)
                            next.delete(p.id)
                            return next
                          })
                        }}
                        onKeyDown={(e) => handleInventaireKeyDown(e, p.id, inventaireProducts, p)}
                        onBlur={() => {
                          if (hasChanged && !isSaved) handleInventaireSave(p)
                        }}
                        ref={(el) => { inventoryRefs.current[p.id] = el }}
                        className="w-20 px-2.5 py-2 rounded-xl text-sm text-right transition-all duration-300"
                        style={{
                          background: isSaved
                            ? 'rgba(123,163,122,0.15)'
                            : 'rgba(255,240,220,0.06)',
                          border: isSaved
                            ? '1px solid rgba(123,163,122,0.4)'
                            : '1px solid rgba(255,240,220,0.08)',
                          outline: 'none',
                          color: isSaved ? 'var(--primary)' : 'inherit',
                        }}
                        onFocus={(e) => {
                          e.target.style.borderColor = 'var(--primary)'
                        }}
                      />
                      <span className="text-xs text-[var(--muted-foreground)] w-10 truncate">{p.unit}</span>
                      <div className="w-6 h-6 flex items-center justify-center">
                        {isSaving && (
                          <div className="w-4 h-4 rounded-full border-2 border-[var(--primary)] border-t-transparent animate-spin" />
                        )}
                        {isSaved && !isSaving && (
                          <motion.div
                            initial={{ scale: 0 }}
                            animate={{ scale: 1 }}
                            className="w-5 h-5 rounded-full flex items-center justify-center"
                            style={{ background: 'rgba(123,163,122,0.25)' }}
                          >
                            <Check size={11} style={{ color: 'var(--primary)' }} />
                          </motion.div>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </motion.div>
        )}

      </div>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* SHEET: Edit stock                                                  */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <Sheet open={editSheetOpen} onOpenChange={setEditSheetOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[70dvh] overflow-y-auto"
          style={{ background: 'var(--popover)' }}
        >
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left">{editProduct?.name}</SheetTitle>
          </SheetHeader>

          {editProduct && (
            <div className="space-y-4 pb-6">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Stock actuel ({editProduct.unit})</label>
                <input
                  type="number"
                  min="0"
                  step="0.5"
                  value={editStock}
                  onChange={(e) => setEditStock(e.target.value)}
                  className={INPUT_CLASS}
                  autoFocus
                />
              </div>

              <div className="flex gap-2 items-center text-xs text-[var(--muted-foreground)]">
                <span>Stock min: {editProduct.min_stock} {editProduct.unit}</span>
                {editProduct.supplier && (
                  <>
                    <span>·</span>
                    <span>{editProduct.supplier}</span>
                  </>
                )}
              </div>

              <div className="flex gap-2 pt-1">
                {role === 'patron' && (
                  <button
                    onClick={() => setDeleteId(editProduct.id)}
                    className="px-4 py-2.5 rounded-xl text-sm font-medium bg-[rgba(224,82,82,0.15)] text-red-400"
                  >
                    Supprimer
                  </button>
                )}
                <button
                  onClick={handleSaveStock}
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50"
                  style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer'}
                </button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* SHEET: Add product (patron only)                                   */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <Sheet open={addSheetOpen} onOpenChange={setAddSheetOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl border-t border-[rgba(255,240,220,0.08)] max-h-[90dvh] overflow-y-auto"
          style={{ background: 'var(--popover)' }}
        >
          <SheetHeader className="mb-5">
            <SheetTitle className="text-left">Nouveau produit</SheetTitle>
          </SheetHeader>

          <div className="space-y-4 pb-6">
            {/* Name */}
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Nom *</label>
              <input
                type="text"
                value={newProductForm.name}
                onChange={(e) => setNewProductForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Ex: Absolut Vodka"
                className={INPUT_CLASS}
              />
            </div>

            {/* Category */}
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Catégorie</label>
              <div className="relative">
                <select
                  value={newProductForm.category}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, category: e.target.value as Category }))}
                  className={INPUT_CLASS + ' appearance-none pr-8'}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
                  ))}
                </select>
                <ChevronDown size={13} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] pointer-events-none" />
              </div>
            </div>

            {/* Domain */}
            <div className="space-y-1.5">
              <label className={LABEL_CLASS}>Domaine</label>
              <div className="grid grid-cols-2 gap-2">
                {(['boissons', 'vins'] as const).map((d) => (
                  <button
                    key={d}
                    onClick={() => setNewProductForm((f) => ({ ...f, domain: d }))}
                    className="py-2 rounded-xl text-sm font-medium transition-all duration-150 capitalize"
                    style={
                      newProductForm.domain === d
                        ? { background: 'var(--primary)', color: 'var(--primary-foreground)' }
                        : { background: 'rgba(255,240,220,0.06)', color: 'var(--muted-foreground)' }
                    }
                  >
                    {d === 'boissons' ? 'Boissons' : 'Vins'}
                  </button>
                ))}
              </div>
            </div>

            {/* Unit + Min stock */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Unité</label>
                <input
                  type="text"
                  value={newProductForm.unit}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, unit: e.target.value }))}
                  placeholder="bouteille"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Stock min</label>
                <input
                  type="number"
                  min="0"
                  value={newProductForm.min_stock}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, min_stock: e.target.value }))}
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Bottle size + Supplier */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Contenance</label>
                <input
                  type="text"
                  value={newProductForm.bottle_size}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, bottle_size: e.target.value }))}
                  placeholder="70cl"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-1.5">
                <label className={LABEL_CLASS}>Fournisseur</label>
                <input
                  type="text"
                  value={newProductForm.supplier}
                  onChange={(e) => setNewProductForm((f) => ({ ...f, supplier: e.target.value }))}
                  placeholder="Ex: Metro"
                  className={INPUT_CLASS}
                />
              </div>
            </div>

            {/* Save */}
            <button
              onClick={handleAddProduct}
              disabled={addingSaving || !newProductForm.name.trim()}
              className="w-full py-2.5 rounded-xl text-sm font-semibold mt-2 disabled:opacity-50"
              style={{ background: 'var(--primary)', color: 'var(--primary-foreground)' }}
            >
              {addingSaving ? 'Enregistrement…' : 'Ajouter le produit'}
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {/* ════════════════════════════════════════════════════════════════════ */}
      {/* Delete confirm overlay                                             */}
      {/* ════════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {deleteId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-end justify-center p-4 pb-8"
            style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
            onClick={() => setDeleteId(null)}
          >
            <motion.div
              initial={{ y: 40 }}
              animate={{ y: 0 }}
              exit={{ y: 40 }}
              onClick={(e) => e.stopPropagation()}
              className="glass-card p-5 w-full max-w-sm space-y-4"
            >
              <p className="text-sm font-medium text-center">
                Supprimer &quot;{products.find((p) => p.id === deleteId)?.name}&quot; ?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setDeleteId(null)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-[rgba(255,240,220,0.06)] text-[var(--muted-foreground)]"
                >
                  Annuler
                </button>
                <button
                  onClick={() => handleDelete(deleteId)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-[rgba(224,82,82,0.2)] text-red-400"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
