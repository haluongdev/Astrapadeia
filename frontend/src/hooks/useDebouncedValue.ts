import { useEffect, useState } from 'react';

/**
 * Trì hoãn cập nhật giá trị tìm kiếm/lọc theo khoảng `delayMs` (mặc định 280ms)
 * giúp tránh bắn truy vấn ILIKE lên PostgreSQL trên từng phím gõ.
 */
export function useDebouncedValue<T>(value: T, delayMs = 280): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebounced(value);
    }, Math.max(0, delayMs));
    return () => {
      clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}
