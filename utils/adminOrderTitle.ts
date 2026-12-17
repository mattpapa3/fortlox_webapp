const titles: Record<string, Record<string, string>> = {
    'New Box': { 'Fort Lox': 'New Box Delivery', 'Customer': 'New Box Pick Up' },
    'Customer Retrieval': { 'Fort Lox': 'Fort Lox Delivery', 'Customer': 'Customer Pick Up' },
    'Fort Lox Retrieval': { 'Fort Lox': 'Fort Lox Pick Up', 'Customer': 'Customer Drop Off' },
    'Box Return': { 'Fort Lox': 'Box Return', 'Customer': 'Box Return' },
}

export function getOrderDisplayTitle(type: string, transportMethod: string) {
    return titles[type]?.[transportMethod] || type
}
