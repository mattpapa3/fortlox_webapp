export const isTimeSlotPast = (selectedDate: string, slotTime: string): boolean => {
    if (!selectedDate) return false;
    
    // Create Date object for today in local timezone
    const today = new Date();
    
    // Format today's date as YYYY-MM-DD
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    const todayStr = `${year}-${month}-${day}`;
    
    // Only apply the restriction if the selected date is today
    if (selectedDate !== todayStr) return false;

    const currentHour = today.getHours();
    const slotHour = parseInt(slotTime.split(':')[0], 10);
    
    return currentHour >= slotHour;
};
