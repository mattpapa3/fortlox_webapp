'use client'

import { useEffect, useState } from 'react'
import { createBrowserClient } from '@supabase/ssr'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Image from 'next/image'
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

    // Rename Modal State
    const [isRenameModalOpen, setIsRenameModalOpen] = useState(false)
    const [newBoxName, setNewBoxName] = useState('')
    const [isRenaming, setIsRenaming] = useState(false)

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
    const [isDragging, setIsDragging] = useState(false)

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
                    .select('*, profiles(name, email, phone_number)')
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
    const openRenameModal = () => {
        setNewBoxName(isAdmin ? (box.admin_name || '') : (box.customer_name || ''))
        setIsRenameModalOpen(true)
    }

    const handleRenameSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setIsRenaming(true)
        try {
            const updateField = isAdmin ? 'admin_name' : 'customer_name'
            const { error } = await supabase
                .from('boxes')
                .update({ [updateField]: newBoxName, updated_at: new Date().toISOString() })
                .eq('box_id', box.box_id)

            if (error) throw error

            setBox({ ...box, [updateField]: newBoxName })
            setIsRenameModalOpen(false)
        } catch (error) {
            console.error("Rename failed", error)
        } finally {
            setIsRenaming(false)
        }
    }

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

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragging(true)
    }

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragging(false)
    }

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault()
        setIsDragging(false)
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            const file = e.dataTransfer.files[0]
            if (file.type.startsWith('image/')) {
                setImageFile(file)
            }
        }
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

                    {/* Back Button */}
                    <button onClick={() => router.back()} className="text-[#5f665f] hover:text-[#111111] font-bold text-sm mb-2 inline-block bg-transparent border-none p-0 cursor-pointer text-left">
                        &larr; Back
                    </button>

                    {isAdmin ? (
                        <>
                            {/* ADMIN VIEW */}
                            {/* Owner Details Card */}
                            <div className="bg-white p-8 border border-[#d9dfda] rounded-2xl shadow-sm">
                                <h2 className="text-2xl font-black text-[#1d3557] tracking-tight border-b border-[#eff6ff] pb-4 mb-6 flex items-center gap-2">
                                    <span>👤</span> Owner Details
                                </h2>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                                    <div className="bg-[#f8faf7] p-4 rounded-xl border border-[#eff6ff]">
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Customer Name</p>
                                        <p className="text-lg font-bold text-[#111111]">{box.profiles?.name || 'Unknown'}</p>
                                    </div>
                                    <div className="bg-[#f8faf7] p-4 rounded-xl border border-[#eff6ff]">
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Email Address</p>
                                        <p className="text-lg font-bold text-[#111111] truncate">{box.profiles?.email || 'Unknown'}</p>
                                    </div>
                                    <div className="bg-[#f8faf7] p-4 rounded-xl border border-[#eff6ff]">
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Phone Number</p>
                                        <p className="text-lg font-bold text-[#111111]">{box.profiles?.phone_number || 'Unknown'}</p>
                                    </div>
                                </div>
                            </div>

                            {/* Box Details Card */}
                            <div className="bg-white p-8 border border-[#d9dfda] rounded-2xl shadow-sm space-y-8">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#eff6ff] pb-4">
                                    <h2 className="text-2xl font-black text-[#1d3557] tracking-tight flex items-center gap-2">
                                        <span>📦</span> Box Details
                                    </h2>
                                    <button
                                        onClick={() => setIsQrModalOpen(true)}
                                        className="bg-[#111111] hover:bg-black text-white font-bold py-3 px-6 rounded-xl shadow-md transition flex items-center gap-2 text-sm"
                                    >
                                        <span>🖨️</span> Print QR Code
                                    </button>
                                </div>

                                {/* Box Info Summary */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 bg-[#f8faf7] p-6 rounded-xl border border-[#eff6ff]">
                                    <div>
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Admin Box Name</p>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xl font-black text-[#1d3557]">{box.admin_name || 'Box'}</span>
                                            <button
                                                onClick={openRenameModal}
                                                className="p-1.5 hover:bg-[#eff6ff] text-[#5f665f] hover:text-[#2563eb] rounded-lg transition"
                                                title="Rename Admin Box Name"
                                            >
                                                ✏️
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Customer Box Name</p>
                                        <p className="text-lg font-bold text-[#111111]">{box.customer_name || 'Not set'}</p>
                                    </div>
                                    {/* 
                                    <div>
                                        <p className="text-xs font-extrabold text-[#5f665f] uppercase tracking-wider mb-1">Box Size</p>
                                        <p className="text-lg font-bold text-[#111111]">{box.size} Box</p>
                                    </div>
                                    */}
                                </div>

                                {/* Controls Form */}
                                <div className="pt-2">
                                    <h3 className="text-sm font-extrabold text-[#5f665f] uppercase tracking-wider mb-4">Management & Storage</h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-end">
                                        <div className="sm:col-span-5">
                                            <label className="block text-xs font-extrabold text-[#5f665f] mb-2 uppercase tracking-wider">Box Status</label>
                                            <select
                                                value={editBoxStatus}
                                                onChange={(e) => setEditBoxStatus(e.target.value)}
                                                className="w-full p-3.5 border border-[#d9dfda] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#2563eb] text-base font-bold text-[#111111] bg-white shadow-sm"
                                            >
                                                <option value="Empty_Inventory">Empty Inventory</option>
                                                <option value="With Customer">With Customer</option>
                                                <option value="In Storage">In Storage</option>
                                                <option value="Lost/Damaged">Lost/Damaged</option>
                                            </select>
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label className="block text-xs font-extrabold text-[#eab308] mb-2 uppercase tracking-wider">Warehouse Storage Location</label>
                                            <input
                                                type="text"
                                                value={editWarehouseStorage}
                                                onChange={(e) => setEditWarehouseStorage(e.target.value)}
                                                placeholder="e.g., Shelf A-12"
                                                className="w-full p-3.5 border border-[#fcd5d5] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#eab308] text-base font-bold text-[#eab308] bg-[#fff8f8] shadow-sm"
                                            />
                                        </div>
                                        <div className="sm:col-span-3">
                                            <button
                                                onClick={handleBoxUpdate}
                                                disabled={isUpdatingBox || (editBoxStatus === box.status && editWarehouseStorage === (box.warehouse_storage || ''))}
                                                className="w-full py-3.5 px-6 bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] disabled:bg-[#d9dfda] disabled:text-[#5f665f] disabled:cursor-not-allowed text-white font-bold rounded-xl transition-all shadow-sm text-base"
                                            >
                                                {isUpdatingBox ? 'Saving...' : 'Update Details'}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </>
                    ) : (
                        <>
                            {/* CUSTOMER VIEW */}
                            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                                <div>
                                    <div className="font-black text-[#1d3557] flex items-center gap-3" style={{ fontSize: '2.5rem', lineHeight: '2.5rem' }}>
                                        <span>{box.customer_name || 'Box'}</span>
                                        <button
                                            onClick={openRenameModal}
                                            className="p-2 hover:bg-[#eff6ff] text-[#5f665f] hover:text-[#2563eb] rounded-md transition-opacity"
                                            title="Rename Box"
                                            style={{ fontSize: '1.5rem', display: 'flex', alignItems: 'center' }}
                                        >
                                            ✏️
                                        </button>
                                    </div>
                                    {/* 
                                    {(box.customer_name) && (
                                        <p className="text-lg text-[#5f665f] font-medium mt-1">
                                            {box.size} Box
                                        </p>
                                    )}
                                    */}
                                    <p className="text-sm font-bold text-[#5f665f] bg-[#eff6ff] px-3 py-1 rounded-full inline-block uppercase tracking-wider" style={{ marginTop: '1.5rem', marginBottom: '1rem' }}>
                                        Status: {box.status === 'With Customer' ? 'With You' : box.status.replace('_', ' ')}
                                    </p>
                                </div>
                                <div className="flex gap-3">
                                    {isWithCustomer && (
                                        <button
                                            onClick={() => openModal('add')}
                                            className="bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] text-white font-bold py-3 px-6 rounded-full shadow-md transition"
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
                                            <div className="h-40 bg-[#f5f7f2] flex items-center justify-center border-b border-[#d9dfda] relative">
                                                {item.image_url ? (
                                                    <Image src={item.image_url} alt={item.title} fill className="object-cover" />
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
                                                    className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#5f665f] hover:text-[#2563eb] hover:border-[#2563eb] transition text-sm"
                                                >
                                                    Edit
                                                </button>

                                                {/* ONLY show Delete button if they possess the box */}
                                                {(isWithCustomer) && (
                                                    <button
                                                        onClick={() => confirmDelete(item.item_id)}
                                                        className="flex-1 py-2 bg-white border border-[#d9dfda] rounded font-bold text-[#eab308] hover:bg-[#eab308] hover:text-white transition text-sm"
                                                    >
                                                        Delete
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}

                    {/* --- ADMIN QR CODE MODAL --- */}
                    {isQrModalOpen && box.qr_code && (
                        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm">
                            <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl text-center">
                                <div className="flex justify-between items-center mb-6">
                                    <h2 className="text-2xl font-black text-[#1d3557]">Box Label</h2>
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
                                    className="w-full py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition shadow-md"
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
                                    <h2 className="text-2xl font-black text-[#1d3557]">
                                        {modalMode === 'add' ? 'Add New Item' : 'Edit Item'}
                                    </h2>
                                </div>

                                <form onSubmit={handleSubmit} className="space-y-4">
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Item Name <span className="text-[#eab308]">*</span></label>
                                        <input
                                            type="text"
                                            required
                                            value={title}
                                            onChange={e => setTitle(e.target.value)}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                                            placeholder="e.g., Winter Coat"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Description</label>
                                        <textarea
                                            value={description}
                                            onChange={e => setDescription(e.target.value)}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                                            placeholder="e.g., Black NorthFace jacket, size L"
                                            rows={3}
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Item Image</label>

                                        {/* If they are editing and already have an image, show a tiny preview */}
                                        {imageUrl && !imageFile && (
                                            <div className="mb-2">
                                                <Image src={imageUrl} alt="Current item" width={64} height={64} className="h-16 w-16 object-cover rounded border border-[#d9dfda]" />
                                            </div>
                                        )}

                                        <div
                                            className={`relative border-2 border-dashed rounded-lg p-6 text-center transition-colors ${isDragging ? 'border-[#2563eb] bg-[#eff6ff]' : 'border-[#d9dfda] bg-white hover:border-[#2563eb]'}`}
                                            onDragOver={handleDragOver}
                                            onDragLeave={handleDragLeave}
                                            onDrop={handleDrop}
                                        >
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
                                                className="cursor-pointer flex flex-col items-center justify-center gap-2 w-full h-full"
                                            >
                                                {imageFile ? (
                                                    <img src={URL.createObjectURL(imageFile)} alt="Preview" className="h-32 object-contain rounded mb-2 border border-[#d9dfda]" />
                                                ) : (
                                                    <div className="text-3xl mb-1">📸</div>
                                                )}
                                                <span className={imageFile ? "text-[#111111] font-bold" : "text-[#5f665f]"}>
                                                    {imageFile ? imageFile.name : "Drag & drop an image here, or click to browse"}
                                                </span>
                                                <span className="bg-[#f5f7f2] text-[#5f665f] px-4 py-2 mt-2 rounded text-sm font-bold border border-[#d9dfda] hover:bg-[#d9dfda] transition">
                                                    {imageFile ? "Change Image" : "Browse Files"}
                                                </span>
                                            </label>
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isSubmitting}
                                        className="w-full py-4 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition mt-6"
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
                                        className="flex-1 py-3 bg-[#1d3557] text-white rounded font-bold hover:bg-[#eab308] hover:text-[#111111] transition"
                                    >
                                        Yes, Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* --- RENAME BOX MODAL --- */}
                    {isRenameModalOpen && (
                        <div className="fixed inset-0 bg-black/60 flex items-center justify-center p-4 z-50 backdrop-blur-sm overflow-y-auto">
                            <div className="bg-white rounded-[8px] max-w-sm w-full p-8 shadow-2xl">
                                <div className="flex justify-between items-center mb-6">
                                    <h3 className="text-2xl font-black text-[#1d3557]">Rename Box</h3>
                                    <button onClick={() => setIsRenameModalOpen(false)} className="text-[#5f665f] hover:text-black font-bold text-xl">&times;</button>
                                </div>

                                <form onSubmit={handleRenameSubmit} className="space-y-4">
                                    <div>
                                        <label className="block text-[#111111] font-bold mb-2">Box Name</label>
                                        <input
                                            type="text"
                                            required
                                            maxLength={30}
                                            value={newBoxName}
                                            onChange={e => setNewBoxName(e.target.value)}
                                            className="w-full p-3 border border-[#d9dfda] rounded focus:outline-none focus:border-[#2563eb]"
                                            placeholder={isAdmin ? "e.g., Rack A1" : "e.g., Winter Clothes"}
                                        />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isRenaming}
                                        className="w-full py-3 rounded font-black text-white bg-[#1d3557] hover:bg-[#eab308] hover:text-[#111111] transition mt-2 shadow-md"
                                    >
                                        {isRenaming ? 'Saving...' : 'Save Name'}
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}

                </div>
            </div>
        </>
    )
}