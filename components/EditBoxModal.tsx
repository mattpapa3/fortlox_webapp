'use client'

import { useState, useEffect } from 'react'
import { createBrowserClient } from '@supabase/ssr'

interface EditBoxModalProps {
    isOpen: boolean;
    onClose: () => void;
    box: any;
    onSuccess: (updatedBox: any) => void;
}

export default function EditBoxModal({ isOpen, onClose, box, onSuccess }: EditBoxModalProps) {
    const [editBoxName, setEditBoxName] = useState('')
    const [editBoxStatus, setEditBoxStatus] = useState('')
    const [editBoxWarehouseStorage, setEditBoxWarehouseStorage] = useState('')
    const [isEditingBox, setIsEditingBox] = useState(false)

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    useEffect(() => {
        if (box) {
            setEditBoxName(box.admin_name || box.size + ' Box')
            setEditBoxStatus(box.status || '')
            setEditBoxWarehouseStorage(box.warehouse_storage || '')
        }
    }, [box, isOpen])

    if (!isOpen || !box) return null;

    const handleEditSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsEditingBox(true)
        try {
            const { error } = await supabase
                .from('boxes')
                .update({ 
                    admin_name: editBoxName,
                    status: editBoxStatus,
                    warehouse_storage: editBoxWarehouseStorage || null,
                    updated_at: new Date().toISOString() 
                })
                .eq('box_id', box.box_id)

            if (error) throw error

            onSuccess({
                ...box,
                admin_name: editBoxName,
                status: editBoxStatus,
                warehouse_storage: editBoxWarehouseStorage
            })
            
            onClose()
        } catch (error) {
            console.error("Edit failed", error)
        } finally {
            setIsEditingBox(false)
        }
    }

    return (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
            <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-2xl font-black text-[#1d3557]">Edit Box Details</h3>
                    <button onClick={onClose} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                </div>

                <form onSubmit={handleEditSubmit} className="space-y-4">
                    <div>
                        <label className="block text-[#111111] font-bold mb-2">Admin Box Name</label>
                        <input
                            type="text"
                            required
                            maxLength={30}
                            value={editBoxName}
                            onChange={e => setEditBoxName(e.target.value)}
                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                            placeholder="e.g., Rack A1"
                        />
                    </div>
                    <div>
                        <label className="block text-[#111111] font-bold mb-2">Box Status</label>
                        <select
                            value={editBoxStatus}
                            onChange={(e) => setEditBoxStatus(e.target.value)}
                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                        >
                            <option value="Empty_Inventory">Empty Inventory</option>
                            <option value="With Customer">With Customer</option>
                            <option value="In Storage">In Storage</option>
                            <option value="Lost/Damaged">Lost/Damaged</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-[#111111] font-bold mb-2">Warehouse Storage</label>
                        <input
                            type="text"
                            value={editBoxWarehouseStorage}
                            onChange={e => setEditBoxWarehouseStorage(e.target.value)}
                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                            placeholder="e.g., Shelf A-12"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={isEditingBox}
                        className="w-full py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition mt-4 shadow-md"
                    >
                        {isEditingBox ? 'Saving...' : 'Save Details'}
                    </button>
                </form>
            </div>
        </div>
    )
}
