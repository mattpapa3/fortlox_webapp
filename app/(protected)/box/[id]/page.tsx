'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Navbar from '@/components/Navbar'
import { QRCodeCanvas } from 'qrcode.react'

export default function BoxPage() {
    const router = useRouter()
    const params = useParams()
    const boxId = params.id as string

    // --- State Management ---
    const [user, setUser] = useState<any>(null)
    const [box, setBox] = useState<any>(null)
    const [items, setItems] = useState<any[]>([])
    const [loading, setLoading] = useState(true)
    const [isAdmin, setIsAdmin] = useState(false)
    const [isQrModalOpen, setIsQrModalOpen] = useState(false)
    const [editBoxStatus, setEditBoxStatus] = useState('')
    const [editWarehouseStorage, setEditWarehouseStorage] = useState('')
    const [isUpdatingBox, setIsUpdatingBox] = useState(false)

    // Modal State
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [modalMode, setModalMode] = useState<'add' | 'edit'>('add')
    const [editingItemId, setEditingItemId] = useState<string | null>(null)
    const [isSubmitting, setIsSubmitting] = useState(false)
    const [deleteItemId, setDeleteItemId] = useState<string | null>(null)

    // Form State
    const [title, setTitle] = useState('')
    const [description, setDescription] = useState('')
    const [imageUrl, setImageUrl] = useState('') // Keeps track of existing images
    const [imageFile, setImageFile] = useState<File | null>(null)

    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
    )

    // --- Data Fetching & Security Gate ---
    useEffect(() => {
        const fetchBoxData = async () => {
            // 1. Check Auth
            const { data: { session } } = await supabase.auth.getSession()
            if (!session) {
                router.push('/')
                return
            }
            setUser(session.user)

            const { data: profile } = await supabase
                .from('profiles')
                .select('role')
                .eq('user_id', session.user.id)
                .single()

            // 2. Fetch the Box AND Verify Ownership
            // By adding .eq('user_id', session.user.id), we guarantee they can't spy on someone else's box
            if (profile?.role !== 'Admin') {
                const { data: boxData, error: boxError } = await supabase
                    .from('boxes')
                    .select('*')
                    .eq('box_id', boxId)
                    .eq('user_id', session.user.id)
                    .single()
                if (boxError || !boxData) {
                    console.error("Box not found or unauthorized")
                    router.push('/') // Kick them out if they don't own it
                    return
                }
                setBox(boxData)
                setEditBoxStatus(boxData.status)
            }
            else {
                setIsAdmin(true)
                const { data: boxData, error: boxError } = await supabase
                    .from('boxes')
                    .select('*')
                    .eq('box_id', boxId)
                    .single()
                if (boxError || !boxData) {
                    console.error("Box not found or unauthorized")
                    router.push('/') // Kick them out if they don't own it
                    return
                }
                setBox(boxData)
                setEditBoxStatus(boxData.status)
                setEditWarehouseStorage(boxData.warehouse_storage || '')
            }

            // 3. Fetch the Items inside the box
            const { data: itemsData } = await supabase
                .from('items')
                .select('*')
                .eq('box_id', boxId)
                .order('created_at', { ascending: false })

            if (itemsData) setItems(itemsData)
            setLoading(false)
        }

        fetchBoxData()
    }, [boxId, router, supabase])


    // --- Handlers ---
    const openModal = (mode: 'add' | 'edit', item?: any) => {
        setModalMode(mode)
        setImageFile(null)
        if (mode === 'edit' && item) {
            setEditingItemId(item.item_id)
            setTitle(item.title)
            setDescription(item.description || '')
            setImageUrl(item.image_url || '')
        } else {
            setEditingItemId(null)
            setTitle('')
            setDescription('')
            setImageUrl('')
        }
        setIsModalOpen(true)
    }

    const downloadQRCode = () => {
        const canvas = document.getElementById('qr-code-canvas') as HTMLCanvasElement
        if (!canvas) return

        const pngUrl = canvas.toDataURL('image/png').replace('image/png', 'image/octet-stream')
        const downloadLink = document.createElement('a')
        downloadLink.href = pngUrl
        downloadLink.download = `FortLox-Box-${box.name || box.size}.png`
        document.body.appendChild(downloadLink)
        downloadLink.click()
        document.body.removeChild(downloadLink)
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsSubmitting(true)

        try {
            let finalImageUrl = imageUrl

            if (imageFile) {
                // Create a unique file name (e.g., boxId/timestamp.jpg)
                const fileExt = imageFile.name.split('.').pop()
                const fileName = `${box.box_id}/${Date.now()}.${fileExt}`

                // Upload to Supabase Storage
                const { error: uploadError } = await supabase.storage
                    .from('item-images')
                    .upload(fileName, imageFile)

                if (uploadError) throw uploadError

                // Get the permanent public URL
                const { data: publicUrlData } = supabase.storage
                    .from('item-images')
                    .getPublicUrl(fileName)

                finalImageUrl = publicUrlData.publicUrl
            }
            if (modalMode === 'add') {
                const { data: newItem, error } = await supabase
                    .from('items')
                    .insert([{
                        box_id: box.box_id,
                        user_id: user.id,
                        title,
                        description: description || null,
                        image_url: finalImageUrl || null
                    }])
                    .select()
                    .single()

                if (error) throw error
                setItems([newItem, ...items]) // Update UI instantly
            }
            else if (modalMode === 'edit') {
                const { data: updatedItem, error } = await supabase
                    .from('items')
                    .update({
                        title,
                        description: description || null,
                        image_url: finalImageUrl || null,
                        updated_at: new Date().toISOString()
                    })
                    .eq('item_id', editingItemId)
                    .select()
                    .single()

                if (error) throw error
                // Update the specific item in our local state array
                setItems(items.map(i => i.item_id === editingItemId ? updatedItem : i))
            }

            setIsModalOpen(false)
        } catch (error: any) {
            alert(`Error: ${error.message}`)
        } finally {
            setIsSubmitting(false)
        }
    }

    const confirmDelete = (itemId: string) => {
        setDeleteItemId(itemId)
    }

    const handleDelete = async () => {
        if (!deleteItemId) return

        try {
            const { error } = await supabase
                .from('items')
                .delete()
                .eq('item_id', deleteItemId)

            if (error) throw error
            setItems(items.filter(i => i.item_id !== deleteItemId)) // Remove from UI
            setDeleteItemId(null)
        } catch (error: any) {
            alert(`Failed to delete: ${error.message}`)
        }
    }


    // --- UI Rendering ---
    if (loading) return <div className="min-h-screen flex items-center justify-center bg-[#f5f7f2]">Loading...</div>
    if (!box) return null // Failsafe

    // strict conditional logic check
    const isWithCustomer = box.status === 'With Customer'

    // --- ADMIN HANDLERS ---
    const handleBoxUpdate = async () => {
        setIsUpdatingBox(true)
        try {
            const { error } = await supabase
                .from('boxes')
                .update({
                    status: editBoxStatus,
                    warehouse_storage: editWarehouseStorage || null, // Convert empty strings to NULL
                    updated_at: new Date().toISOString()
                })
                .eq('box_id', box.box_id)

            if (error) throw error

            // Instantly update the UI
            setBox({ ...box, status: editBoxStatus, warehouse_storage: editWarehouseStorage })
        } catch (error: any) {
            alert(`Failed to update box: ${error.message}`)
        } finally {
            setIsUpdatingBox(false)
        }
    }
    return (
        <>
            <Navbar />
            <div className="min-h-screen bg-[#f5f7f2] pt-32 pb-12 px-4 sm:px-6 lg:px-8 font-sans">
                <div className="max-w-5xl mx-auto space-y-8">

                    {/* Header & Navigation */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                        <div>
                            <button onClick={() => router.back()} className="text-[#5f665f] hover:text-[#111111] font-bold text-sm mb-2 inline-block bg-transparent border-none p-0 cursor-pointer text-left">
                                &larr; Back
                            </button>
                            <div className="font-black text-[#063f2b] flex items-center gap-3" style={{ fontSize: '2.5rem', lineHeight: '2.5rem' }}>
                                {box.name || `${box.size} Box`}
                            </div>
                            {box.name && (
                                <p className="text-lg text-[#5f665f] font-medium mt-1">
                                    {box.size} Box
                                </p>
                            )}
                            {!isAdmin && (
                                <p className="text-sm font-bold text-[#5f665f] bg-[#e6f4ea] px-3 py-1 rounded-full inline-block uppercase tracking-wider" style={{ marginTop: '1.5rem', marginBottom: '1rem' }}>
                                    Status: {box.status === 'With Customer' ? 'With You' : box.status.replace('_', ' ')}
                                </p>
                            )}

                            {/* ADMIN VIEW: Inline Control Panel */}
                            {isAdmin && (
                                <div className="p-4 bg-white border border-[#d9dfda] rounded-xl shadow-sm flex flex-col sm:flex-row gap-4 items-end w-full max-w-2xl" style={{ marginTop: '2rem' }}>
                                    <div className="flex-1 w-full">
                                        <label className="block text-xs font-bold text-[#5f665f] mb-1 uppercase tracking-wider">Box Status</label>
                                        <select
                                            value={editBoxStatus}
                                            onChange={(e) => setEditBoxStatus(e.target.value)}
                                            className="w-full p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c] text-sm font-bold text-[#111111] bg-[#f5f7f2]"
                                        >
                                            <option value="Empty_Inventory">Empty Inventory</option>
                                            <option value="With Customer">With Customer</option>
                                            <option value="In Storage">In Storage</option>
                                            <option value="Lost/Damaged">Lost/Damaged</option>
                                        </select>
                                    </div>
                                    <div className="flex-1 w-full">
                                        <label className="block text-xs font-bold text-[#5f665f] mb-1 uppercase tracking-wider">Warehouse Storage</label>
                                        <input
                                            type="text"
                                            value={editWarehouseStorage}
                                            onChange={(e) => setEditWarehouseStorage(e.target.value)}
                                            placeholder="e.g., Shelf A-12"
                                            className="w-full p-2 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c] text-sm font-medium bg-[#f5f7f2]"
                                        />
                                    </div>
                                    <button
                                        onClick={handleBoxUpdate}
                                        // Button is disabled if nothing has changed to prevent empty network requests
                                        disabled={isUpdatingBox || (editBoxStatus === box.status && editWarehouseStorage === (box.warehouse_storage || ''))}
                                        className="py-2 px-6 bg-[#111111] hover:bg-black disabled:bg-[#d9dfda] disabled:text-[#5f665f] disabled:cursor-not-allowed text-white font-bold rounded transition text-sm whitespace-nowrap h-[38px]"
                                    >
                                        {isUpdatingBox ? 'Saving...' : 'Update Details'}
                                    </button>
                                </div>
                            )}
                        </div>
                        <div className="flex gap-3">
                            {isAdmin && (
                                <button
                                    onClick={() => setIsQrModalOpen(true)}
                                    className="bg-[#111111] hover:bg-black text-white font-bold py-3 px-6 rounded-full shadow-md transition"
                                >
                                    🖨️ QR Code
                                </button>
                            )}

                            {/* ONLY show Add button if they actually have physical possession of the box */}
                            {(isWithCustomer || isAdmin) && (
                                <button
                                    onClick={() => openModal('add')}
                                    className="bg-[#087a4c] hover:bg-[#063f2b] text-white font-bold py-3 px-6 rounded-full shadow-md transition"
                                >
                                    + Add Item
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Items Grid */}
                    {items.length === 0 ? (
                        <div className="bg-white p-12 border border-[#d9dfda] rounded-xl text-center shadow-sm">
                            <span className="text-4xl mb-4 block">🪹</span>
                            <h3 className="text-xl font-bold text-[#111111]">This box is empty</h3>
                            <p className="text-[#5f665f] mt-2">
                                {isWithCustomer ? "Click the button above to start logging your items." : "You cannot add items while this box is in storage."}
                            </p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                            {items.map((item) => (
                                <div key={item.item_id} className="bg-white border border-[#d9dfda] rounded-xl overflow-hidden shadow-sm flex flex-col">
                                    {/* Image / Emoji Header */}
                                    <div className="h-40 bg-[#f5f7f2] flex items-center justify-center border-b border-[#d9dfda]">
                                        {item.image_url ? (
                                            <img src={item.image_url} alt={item.title} className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-6xl opacity-50">🏷️</span>
                                        )}
                                    </div>

                                    {/* Content */}
                                    <div className="p-4 flex-1">
                                        <h3 className="font-bold text-[#111111] text-lg truncate">{item.title}</h3>
                                        {item.description && (
                                            <p className="text-[#5f665f] text-sm mt-1 line-clamp-2">{item.description}</p>
                                        )}
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="p-4 bg-[#f5f7f2] border-t border-[#d9dfda] flex gap-2">
                                        <button
                                            onClick={() => openModal('edit', item)}
                                            className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#087a4c] hover:border-[#087a4c] transition text-sm"
                                        >
                                            Edit
                                        </button>

                                        {/* ONLY show Delete button if they possess the box */}
                                        {(isWithCustomer || isAdmin) && (
                                            <button
                                                onClick={() => confirmDelete(item.item_id)}
                                                className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#c91e2d] hover:bg-[#c91e2d] hover:text-white transition text-sm"
                                            >
                                                Delete
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* --- ADMIN QR CODE MODAL --- */}
                    {isQrModalOpen && box.qr_code && (
                        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                            <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl text-center">
                                <div className="flex justify-between items-center mb-6">
                                    <h2 className="text-2xl font-black text-[#063f2b]">Box Label</h2>
                                    <button onClick={() => setIsQrModalOpen(false)} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                                </div>

                                {/* The visible Canvas that the library renders */}
                                <div className="flex justify-center bg-white p-4 border border-[#d9dfda] rounded-xl mb-6">
                                    <QRCodeCanvas
                                        id="qr-code-canvas"
                                        value={box.qr_code}
                                        size={200}
                                        level={"H"} // High error correction
                                    />
                                </div>

                                <p className="text-xs text-[#5f665f] break-all mb-6">
                                    {box.qr_code}
                                </p>

                                <button
                                    onClick={downloadQRCode}
                                    className="w-full py-4 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition shadow-md"
                                >
                                    Download
                                </button>
                            </div>
                        </div>
                    )}


                    {/* Add / Edit Modal */}
                    {isModalOpen && (
                        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                            <div className="relative bg-white rounded-[8px] max-w-md w-full p-8 shadow-2xl">
                                <button
                                    onClick={() => setIsModalOpen(false)}
                                    className="absolute top-4 right-4 text-[#5f665f] hover:text-[#111111] hover:bg-[#f5f7f2] w-8 h-8 rounded-full flex items-center justify-center font-bold text-xl transition"
                                >
                                    &times;
                                </button>
                                <div className="mb-6">
                                    <h2 className="text-2xl font-black text-[#063f2b]">
                                        {modalMode === 'add' ? 'Add New Item' : 'Edit Item'}
                                    </h2>
                                </div>

                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Item Name <span className="text-[#c91e2d]">*</span></label>
                                        <input
                                            type="text"
                                            required
                                            value={title}
                                            onChange={e => setTitle(e.target.value)}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c]"
                                            placeholder="e.g., Winter Coat"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Description</label>
                                        <textarea
                                            value={description}
                                            onChange={e => setDescription(e.target.value)}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#087a4c]"
                                            placeholder="e.g., Black NorthFace jacket, size L"
                                            rows={3}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Item Image</label>

                                        {/* If they are editing and already have an image, show a tiny preview */}
                                        {imageUrl && !imageFile && (
                                            <div className="mb-2">
                                                <img src={imageUrl} alt="Current item" className="h-16 w-16 object-cover rounded border border-[#d9dfda]" />
                                            </div>
                                        )}

                                        <div className="relative">
                                            <input
                                                type="file"
                                                id="imageUpload"
                                                accept="image/*" // Only allow image files
                                                onChange={e => {
                                                    if (e.target.files && e.target.files[0]) {
                                                        setImageFile(e.target.files[0])
                                                    }
                                                }}
                                                className="hidden"
                                            />
                                            <label
                                                htmlFor="imageUpload"
                                                className="flex items-center justify-between w-full p-3 border border-[#d9dfda] rounded cursor-pointer hover:border-[#087a4c] transition bg-white"
                                            >
                                                <span className={imageFile ? "text-[#111111]" : "text-[#5f665f]"}>
                                                    {imageFile ? imageFile.name : "Select an image..."}
                                                </span>
                                                <span className="bg-[#f5f7f2] text-[#5f665f] px-3 py-1 rounded text-sm font-bold border border-[#d9dfda]">Browse</span>
                                            </label>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full py-4 rounded font-black text-white bg-[#087a4c] hover:bg-[#063f2b] transition mt-6"
                                    >
                                        {isSubmitting ? 'Saving...' : 'Save Item'}
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}

                    {/* Delete Confirmation Modal */}
                    {deleteItemId && (
                        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                            <div className="bg-white rounded-[8px] max-w-sm w-full p-6 shadow-2xl text-center">
                                <h2 className="text-xl font-black text-[#111111] mb-2">Delete Item?</h2>
                                <p className="text-[#5f665f] mb-6">Are you sure you want to delete this item? This action cannot be undone.</p>
                                <div className="flex gap-4">
                                    <button
                                        onClick={() => setDeleteItemId(null)}
                                        className="flex-1 py-3 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#111111] hover:bg-[#f5f7f2] transition"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        onClick={handleDelete}
                                        className="flex-1 py-3 bg-[#c91e2d] text-white rounded font-bold hover:bg-[#a01622] transition"
                                    >
                                        Yes, Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </>
    )
}