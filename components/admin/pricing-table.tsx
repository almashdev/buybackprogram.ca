'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const DEVICE_TYPES = ['phone', 'tablet', 'laptop', 'other']
const CONDITIONS = ['new', 'excellent', 'good', 'fair', 'poor']

const BLANK = {
  device_type: 'phone', brand: '', model: '', storage_gb: '', condition: 'good',
  carrier: 'unlocked', base_price_cad: '', active: true,
}

export function PricingTable({ initialData }: { initialData: any[] }) {
  const router = useRouter()
  const [data, setData] = useState(initialData)
  const [editing, setEditing] = useState<Record<string, any>>({})
  const [adding, setAdding] = useState(false)
  const [newRow, setNewRow] = useState<any>(BLANK)
  const [loading, setLoading] = useState(false)

  async function saveEdit(id: string) {
    setLoading(true)
    const res = await fetch(`/api/admin/pricing/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(editing[id]),
    })
    const json = await res.json()
    setData((prev) => prev.map((r) => (r.id === id ? json.data : r)))
    setEditing((prev) => { const n = { ...prev }; delete n[id]; return n })
    setLoading(false)
  }

  async function toggleActive(id: string, active: boolean) {
    setLoading(true)
    const res = await fetch(`/api/admin/pricing/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    })
    const json = await res.json()
    setData((prev) => prev.map((r) => (r.id === id ? json.data : r)))
    setLoading(false)
  }

  async function deleteRow(id: string) {
    if (!confirm('Delete this pricing entry?')) return
    setLoading(true)
    await fetch(`/api/admin/pricing/${id}`, { method: 'DELETE' })
    setData((prev) => prev.filter((r) => r.id !== id))
    setLoading(false)
  }

  async function addRow() {
    setLoading(true)
    const res = await fetch('/api/admin/pricing', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newRow, storage_gb: newRow.storage_gb ? parseInt(newRow.storage_gb) : null }),
    })
    const json = await res.json()
    setData((prev) => [...prev, json.data])
    setAdding(false)
    setNewRow(BLANK)
    setLoading(false)
  }

  const cols = ['device_type', 'brand', 'model', 'storage_gb', 'condition', 'carrier', 'base_price_cad']

  return (
    <div>
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-100 bg-gray-50">
                {['Type', 'Brand', 'Model', 'Storage', 'Condition', 'Carrier', 'Price (CAD)', 'Active', 'Actions'].map((h) => (
                  <th key={h} className="text-left px-3 py-3 text-gray-500 font-medium whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {data.map((row) => {
                const isEditing = !!editing[row.id]
                const editData = editing[row.id] ?? row
                return (
                  <tr key={row.id} className={`hover:bg-gray-50 ${!row.active ? 'opacity-50' : ''}`}>
                    {isEditing ? (
                      <>
                        <td className="px-3 py-2">
                          <select value={editData.device_type} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], device_type: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-full">
                            {DEVICE_TYPES.map((t) => <option key={t}>{t}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2"><input value={editData.brand} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], brand: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-full" /></td>
                        <td className="px-3 py-2"><input value={editData.model} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], model: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-full" /></td>
                        <td className="px-3 py-2"><input type="number" value={editData.storage_gb ?? ''} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], storage_gb: e.target.value ? parseInt(e.target.value) : null } }))} className="border rounded px-1 py-0.5 text-xs w-16" /></td>
                        <td className="px-3 py-2">
                          <select value={editData.condition} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], condition: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-full">
                            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                          </select>
                        </td>
                        <td className="px-3 py-2"><input value={editData.carrier ?? ''} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], carrier: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-full" /></td>
                        <td className="px-3 py-2"><input type="number" value={editData.base_price_cad} onChange={(e) => setEditing((p) => ({ ...p, [row.id]: { ...p[row.id], base_price_cad: e.target.value } }))} className="border rounded px-1 py-0.5 text-xs w-20" /></td>
                        <td className="px-3 py-2 text-center">—</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            <button onClick={() => saveEdit(row.id)} disabled={loading} className="px-2 py-0.5 bg-gray-900 text-white rounded text-xs">Save</button>
                            <button onClick={() => setEditing((p) => { const n = { ...p }; delete n[row.id]; return n })} className="px-2 py-0.5 border rounded text-xs">Cancel</button>
                          </div>
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="px-3 py-2 capitalize">{row.device_type}</td>
                        <td className="px-3 py-2">{row.brand}</td>
                        <td className="px-3 py-2">{row.model}</td>
                        <td className="px-3 py-2">{row.storage_gb ? `${row.storage_gb}GB` : '—'}</td>
                        <td className="px-3 py-2 capitalize">{row.condition}</td>
                        <td className="px-3 py-2">{row.carrier || '—'}</td>
                        <td className="px-3 py-2 font-medium">${row.base_price_cad}</td>
                        <td className="px-3 py-2 text-center">
                          <button onClick={() => toggleActive(row.id, !row.active)} disabled={loading} className={`text-xs px-2 py-0.5 rounded-full ${row.active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {row.active ? 'Active' : 'Off'}
                          </button>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            <button onClick={() => setEditing((p) => ({ ...p, [row.id]: { ...row } }))} className="px-2 py-0.5 border rounded text-xs hover:bg-gray-50">Edit</button>
                            <button onClick={() => deleteRow(row.id)} disabled={loading} className="px-2 py-0.5 border border-red-200 text-red-500 rounded text-xs hover:bg-red-50">Del</button>
                          </div>
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
              {adding && (
                <tr className="bg-blue-50">
                  <td className="px-3 py-2">
                    <select value={newRow.device_type} onChange={(e) => setNewRow((p: any) => ({ ...p, device_type: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-full">
                      {DEVICE_TYPES.map((t) => <option key={t}>{t}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2"><input value={newRow.brand} onChange={(e) => setNewRow((p: any) => ({ ...p, brand: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-full" placeholder="Brand" /></td>
                  <td className="px-3 py-2"><input value={newRow.model} onChange={(e) => setNewRow((p: any) => ({ ...p, model: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-full" placeholder="Model" /></td>
                  <td className="px-3 py-2"><input type="number" value={newRow.storage_gb} onChange={(e) => setNewRow((p: any) => ({ ...p, storage_gb: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-16" placeholder="GB" /></td>
                  <td className="px-3 py-2">
                    <select value={newRow.condition} onChange={(e) => setNewRow((p: any) => ({ ...p, condition: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-full">
                      {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </td>
                  <td className="px-3 py-2"><input value={newRow.carrier} onChange={(e) => setNewRow((p: any) => ({ ...p, carrier: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-full" placeholder="unlocked" /></td>
                  <td className="px-3 py-2"><input type="number" value={newRow.base_price_cad} onChange={(e) => setNewRow((p: any) => ({ ...p, base_price_cad: e.target.value }))} className="border rounded px-1 py-0.5 text-xs w-20" placeholder="0" /></td>
                  <td className="px-3 py-2 text-center text-xs text-gray-400">—</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      <button onClick={addRow} disabled={loading || !newRow.brand || !newRow.model || !newRow.base_price_cad} className="px-2 py-0.5 bg-blue-600 text-white rounded text-xs disabled:opacity-50">Add</button>
                      <button onClick={() => setAdding(false)} className="px-2 py-0.5 border rounded text-xs">Cancel</button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <button
        onClick={() => setAdding(true)}
        className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800"
      >
        + Add Entry
      </button>
    </div>
  )
}
