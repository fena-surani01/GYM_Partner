import {
  Box, LayoutDashboard, Users, CreditCard, Fingerprint, Wallet, BarChart3, Bell, Briefcase, UserCog, CircleUser, Settings,
  Dumbbell, Waves, HeartPulse, Bike, Flame, Trophy, Timer, Apple, ShieldCheck, Sparkles, Music, Zap, Blocks, Globe, ScrollText,
} from 'lucide-react'

// Icons that modules and landing features may reference by name (keeps the bundle small).
export const ICONS = {
  Box, LayoutDashboard, Users, CreditCard, Fingerprint, Wallet, BarChart3, Bell, Briefcase, UserCog, CircleUser, Settings,
  Dumbbell, Waves, HeartPulse, Bike, Flame, Trophy, Timer, Apple, ShieldCheck, Sparkles, Music, Zap, Blocks, Globe, ScrollText,
}
export const FEATURE_ICONS = ['Dumbbell', 'Waves', 'HeartPulse', 'Users', 'Bike', 'Flame', 'Trophy', 'Timer', 'Apple', 'ShieldCheck', 'Sparkles', 'Music', 'Zap']

export function Icon({ name, size = 18, ...rest }) {
  const I = ICONS[name] || Box
  return <I size={size} {...rest} />
}
