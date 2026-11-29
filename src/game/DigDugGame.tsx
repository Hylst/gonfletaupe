// ============================
// GONFLE-TAUPE : composant principal
// Par Hylst - Geoffroy
// ============================

import { useRef, useEffect, useState, useCallback } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, TouchEvent as ReactTouchEvent } from 'react';
import * as GE from './gameEngine';
import * as Audio from './audio';
import { render } from './renderer';

interface DigDugGameProps {
  onGameOver: (score: number, level: number) => void;
  highScore: number;
}

export default function DigDugGame({ onGameOver, highScore }: DigDugGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<GE.GameState>(GE.createGameState(1, 0, 3, highScore));
  const keysRef = useRef<Set<string>>(new Set());
  const keysJustPressedRef = useRef<Set<string>>(new Set());
  const onGameOverRef = useRef(onGameOver);
  const frameCountRef = useRef(0);
  const gameOverCalledRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  onGameOverRef.current = onGameOver;

  const togglePause = useCallback(() => {
    const state = stateRef.current;
    if (state.screen === 'playing') {
      state.screen = 'paused';
      Audio.pauseMusic();
      setPaused(true);
    } else if (state.screen === 'paused') {
      state.screen = 'playing';
      Audio.resumeMusic();
      setPaused(false);
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) await wrapperRef.current?.requestFullscreen?.();
      else await document.exitFullscreen?.();
    } catch {
      /* le navigateur peut refuser sans geste utilisateur */
    }
  }, []);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  useEffect(() => {
    Audio.initAudio();
    Audio.startMusic();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Shift'].includes(e.key)) {
        e.preventDefault();
      }

      if (!keysRef.current.has(e.key)) {
        keysJustPressedRef.current.add(e.key);
      }
      keysRef.current.add(e.key);

      if (e.key === 'p' || e.key === 'P') {
        togglePause();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key);
    };

    const handleMouseDown = (e: MouseEvent) => {
      if ((e.target as HTMLElement)?.closest?.('[data-game-control]')) return;
      if (e.button === 0) keysRef.current.add('MOUSE_DIG');
    };

    const handleMouseUp = () => {
      keysRef.current.delete('MOUSE_DIG');
    };

    const handleTouchStart = (e: TouchEvent) => {
      if ((e.target as HTMLElement)?.closest?.('[data-game-control]')) return;
      keysRef.current.add('MOUSE_DIG');
    };

    const handleTouchEnd = () => {
      keysRef.current.delete('MOUSE_DIG');
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchstart', handleTouchStart);
    window.addEventListener('touchend', handleTouchEnd);

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationId: number;

    const loop = () => {
      frameCountRef.current++;
      const state = stateRef.current;

      if (state.screen === 'gameover') {
        GE.updateParticles(state);
        GE.updateFloatingTexts(state);
        GE.updateGlobalTime(state);
        render(ctx, state, frameCountRef.current);
        if (!gameOverCalledRef.current) {
          gameOverCalledRef.current = true;
          setTimeout(() => onGameOverRef.current(state.score, state.level), 2500);
        }
        animationId = requestAnimationFrame(loop);
        return;
      }

      if (state.screen === 'levelcomplete') {
        state.levelTransitionTimer--;
        GE.updateParticles(state);
        GE.updateFloatingTexts(state);
        GE.updateGlobalTime(state);
        GE.updateScreenFlash(state);
        if (state.levelTransitionTimer <= 0) {
          stateRef.current = GE.createGameState(
            state.level + 1,
            state.score,
            state.lives,
            Math.max(state.score, state.highScore)
          );
        }
      }

      if (state.screen === 'playing') {
        if (state.readyTimer > 0) {
          state.readyTimer--;
        } else {
          GE.updatePlayer(state, keysRef.current);
          GE.updateEnemies(state);
          GE.updatePump(state,
            keysJustPressedRef.current.has(' ') ||
            keysJustPressedRef.current.has('Space')
          );
          GE.updateRocks(state);
          GE.checkCollisions(state);
          GE.checkWinCondition(state);
          GE.updateHurryUp(state);
          GE.updateVegetables(state);
          GE.updatePowerUps(state);
        }

        GE.updateParticles(state);
        GE.updateFloatingTexts(state);
        GE.updateBonusTimer(state);
        GE.updateShake(state);
        GE.updateGlobalTime(state);
        GE.updateScreenFlash(state);
        GE.updateSlowMotion(state);
      }

      if (state.screen === 'paused') {
        GE.updateGlobalTime(state);
      }

      keysJustPressedRef.current.clear();

      render(ctx, state, frameCountRef.current);

      animationId = requestAnimationFrame(loop);
    };

    animationId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationId);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
      Audio.stopMusic();
    };
  }, [togglePause]);

  const touchKey = (key: string, pressed: boolean) => {
    if (pressed) {
      if (!keysRef.current.has(key)) keysJustPressedRef.current.add(key);
      keysRef.current.add(key);
    } else {
      keysRef.current.delete(key);
    }
  };

  const controlProps = (key: string) => ({
    'data-game-control': 'true',
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      touchKey(key, true);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      touchKey(key, false);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      touchKey(key, false);
    },
    onPointerLeave: () => touchKey(key, false),
    onTouchStart: (e: ReactTouchEvent<HTMLButtonElement>) => e.stopPropagation(),
    onTouchEnd: (e: ReactTouchEvent<HTMLButtonElement>) => e.stopPropagation(),
    onContextMenu: (e: ReactMouseEvent<HTMLButtonElement>) => e.preventDefault(),
  });

  const padButton = 'flex h-12 w-12 items-center justify-center rounded-xl border border-purple-400/40 bg-[#160a2c]/90 text-xl text-yellow-200 shadow-lg active:scale-95 active:bg-purple-700/60 select-none';
  const iconButton = 'flex h-11 w-11 items-center justify-center rounded-xl border border-purple-400/40 bg-[#160a2c]/85 text-lg text-yellow-200 shadow-lg active:scale-95';

  return (
    <div
      ref={wrapperRef}
      className="relative flex h-full w-full flex-col items-center justify-center gap-2 bg-[#0a0a20]"
      style={{ minHeight: 0 }}
    >
      <div
        className="flex max-w-full flex-col items-stretch gap-1.5"
        style={{ width: 'min(100%, calc((100dvh - 9.5rem) * 1.0127 + 6px))' }}
      >
        <div className="flex justify-end gap-1.5" data-game-control="true">
          <button
            type="button"
            onClick={togglePause}
            className={iconButton}
            aria-label={paused ? 'Reprendre la partie' : 'Mettre en pause'}
            title={paused ? 'Reprendre (P)' : 'Pause (P)'}
          >
            {paused ? '▶' : '⏸'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            className={iconButton}
            aria-label={isFullscreen ? 'Quitter le plein écran' : 'Passer en plein écran'}
            title={isFullscreen ? 'Quitter le plein écran' : 'Plein écran'}
          >
            {isFullscreen ? '⤡' : '⛶'}
          </button>
        </div>

        <div className="relative flex items-center justify-center" style={{ minHeight: 0 }}>
          <canvas
            ref={canvasRef}
            width={GE.CANVAS_W}
            height={GE.CANVAS_H}
            className="block rounded-lg shadow-2xl"
            style={{
              imageRendering: 'pixelated',
              width: '100%',
              height: 'auto',
              maxHeight: 'calc(100dvh - 9.5rem)',
              border: '3px solid #4A2080',
              boxShadow: '0 0 30px rgba(74, 32, 128, 0.4), 0 0 60px rgba(74, 32, 128, 0.2)',
            }}
          />

          {paused && (
            <button
              type="button"
              onClick={togglePause}
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-lg bg-black/65 text-yellow-200 backdrop-blur-sm"
              aria-label="Reprendre la partie"
            >
              <span className="text-3xl font-black tracking-widest">PAUSE</span>
              <span className="text-sm text-purple-200">Toucher pour reprendre</span>
            </button>
          )}
        </div>
      </div>

      <div className="hidden w-full max-w-xl items-end justify-between gap-4 px-2 max-sm:flex [@media(pointer:coarse)]:flex">
        <div className="grid grid-cols-3 gap-1.5" data-game-control="true">
          <button type="button" className={`${padButton} col-start-2`} {...controlProps('ArrowUp')} aria-label="Haut">▲</button>
          <button type="button" className={`${padButton} col-start-1 row-start-2`} {...controlProps('ArrowLeft')} aria-label="Gauche">◀</button>
          <button type="button" className={`${padButton} col-start-2 row-start-2`} {...controlProps('ArrowDown')} aria-label="Bas">▼</button>
          <button type="button" className={`${padButton} col-start-3 row-start-2`} {...controlProps('ArrowRight')} aria-label="Droite">▶</button>
        </div>
        <button
          type="button"
          className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-orange-300/60 bg-gradient-to-b from-orange-500 to-red-700 text-xs font-black tracking-wide text-white shadow-lg active:scale-95"
          {...controlProps(' ')}
          aria-label="Pomper"
        >
          POMPE
        </button>
      </div>
    </div>
  );
}
