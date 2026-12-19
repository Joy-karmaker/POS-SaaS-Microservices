import { MoonIcon, SunIcon } from './Icons'
import { useTheme } from '../hooks/useTheme'

export function ThemeToggle({ className = '', style = {} }) {
  const { theme, toggleTheme } = useTheme()
  const isDark = theme === 'dark'

  return (
    <button
      type="button"
      className={`theme-toggle-btn ${className}`}
      onClick={toggleTheme}
      style={style}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
    >
      {isDark ? (
        <SunIcon size={18} style={{ color: '#f3ae56' }} />
      ) : (
        <MoonIcon size={18} style={{ color: '#64748b' }} />
      )}
      <span className="theme-toggle-label">{isDark ? 'Light' : 'Dark'}</span>
    </button>
  )
}
