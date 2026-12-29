// react-toggle-dark-mode 冇自帶 type（package.json 話有 dist/index.d.ts，實際冇入面），
// 呢度按 dist/react-toggle-dark-mode.esm.js 實際 props 手寫一份（只包用得到嗰啲）。
declare module 'react-toggle-dark-mode' {
  import type { CSSProperties, MouseEventHandler } from 'react';
  export interface DarkModeSwitchProps {
    checked?: boolean;
    onChange?: (checked: boolean) => void;
    size?: number;
    sunColor?: string;
    moonColor?: string;
    style?: CSSProperties;
    onClick?: MouseEventHandler<HTMLElement>;
    role?: string;
    tabIndex?: number;
    'aria-label'?: string;
    'aria-labelledby'?: string;
    animationProperties?: {
      dark?: Record<string, unknown>;
      light?: Record<string, unknown>;
      springConfig?: { mass?: number; tension?: number; friction?: number };
    };
  }
  export const DarkModeSwitch: (props: DarkModeSwitchProps) => JSX.Element;
}
