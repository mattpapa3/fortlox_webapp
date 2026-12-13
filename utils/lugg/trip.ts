import { BOX_SIZES } from '../boxSizes'
import type { LuggItem, LuggStop } from './types'

export type TripDirection = 'to_storage' | 'to_customer'
/** 'Box Return': the crew collects boxes the customer is giving back (ending or shrinking their plan). */
export type LuggOrderType = 'Fort Lox Retrieval' | 'Customer Retrieval' | 'Box Return'

export type TripAddress = {
    street: string
    city: string
    state: string
    zip: string
    unit?: string
    instructions?: string
}

// Packed-box weight estimates for crew/vehicle sizing (pounds). Tunable; Lugg uses them only to recommend a vehicle.
const ESTIMATED_WEIGHT_LB: Record<string, number> = { Small: 15, Medium: 30, Large: 40, 'Extra Large': 50 }

export function directionForOrderType(type: string): TripDirection {
    if (type === 'Fort Lox Retrieval') return 'to_storage' // customer's home → warehouse
    if (type === 'Customer Retrieval') return 'to_customer' // warehouse → customer's home
    if (type === 'Box Return') return 'to_storage' // returned boxes go back to the warehouse
    throw new Error(`Lugg delivery is not available for "${type}" requests yet.`)
}

/** The customer cares when the crew reaches their door, so windows are anchored to the customer's stop. */
export function arrivalRefFor(direction: TripDirection): 'origin' | 'destination' {
    return direction === 'to_storage' ? 'origin' : 'destination'
}

const clean = (value: unknown, max: number) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

export function normalizeAddress(input: Partial<TripAddress> | null | undefined): TripAddress {
    const address = {
        street: clean(input?.street, 120),
        city: clean(input?.city, 60),
        state: clean(input?.state, 30).toUpperCase(),
        zip: clean(input?.zip, 10),
        unit: clean(input?.unit, 40) || undefined,
        instructions: clean(input?.instructions, 300) || undefined,
    }
    if (!address.street || !address.city || !address.state || !address.zip) throw new Error('Please fill out the full address.')
    if (!/^\d{5}(-\d{4})?$/.test(address.zip)) throw new Error('Please enter a valid ZIP code.')
    return address
}

export function formatAddress(address: TripAddress) {
    return `${address.street}, ${address.city}, ${address.state} ${address.zip}`
}

export function buildStops(direction: TripDirection, address: TripAddress, warehouse: { address: string, instructions: string }): LuggStop[] {
    const customerStop: LuggStop = {
        location: formatAddress(address),
        ...(address.unit ? { address2: address.unit } : {}),
        ...(address.instructions ? { instructions: address.instructions } : {}),
    }
    const warehouseStop: LuggStop = { location: warehouse.address, instructions: warehouse.instructions }
    return direction === 'to_storage' ? [customerStop, warehouseStop] : [warehouseStop, customerStop]
}

function dimensionsFor(label: string): [number, number, number] {
    const size = BOX_SIZES.find(box => box.label === label)
    if (!size) throw new Error(`Unknown box size "${label}"`)
    const [w, h, l] = size.dimensions.split('x').map(part => Number(part.trim()))
    return [w, h, l]
}

export function boxesToLuggItems(boxes: { size: string }[]): LuggItem[] {
    if (!boxes.length) throw new Error('Please select at least one box.')
    return boxes.map(box => ({ dimensions: dimensionsFor(box.size), weight: ESTIMATED_WEIGHT_LB[box.size] ?? 40 }))
}

export function describeBoxes(boxes: { size: string }[]) {
    const counts = new Map<string, number>()
    for (const box of boxes) counts.set(box.size, (counts.get(box.size) ?? 0) + 1)
    return [...counts].map(([size, count]) => `${count} ${size}`).join(', ') + ` Fort Lox storage box${boxes.length === 1 ? '' : 'es'}`
}
