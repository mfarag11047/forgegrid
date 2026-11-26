import { FactorySimulation } from './simulation';
import { CommandResult, GameCommand, GameMode, SIM_FIXED_DT, WorldState } from './types';

/**
 * Network-agnostic transport boundary between Client UI/Renderer and Simulation.
 *
 * - Prototype phase: LocalTransport executes FactorySimulation directly in-browser.
 * - Multiplayer phase: Swap in WebSocketTransport (e.g. Colyseus / ws / Socket.IO)
 *   that sends GameCommand packets to a Node.js authoritative server running the exact same FactorySimulation.
 */
export interface GameTransport {
  readonly localPlayerId: string;
  sendCommand(cmd: GameCommand): CommandResult;
  step(dt: number): void;
  getWorldState(): WorldState;
  loadWorldState?(nextState: WorldState): void;
  resetWorld?(mode: GameMode, playerName?: string): void;
}

export class LocalTransport implements GameTransport {
  public readonly localPlayerId: string;
  private readonly defaultPlayerName: string;
  private sim: FactorySimulation;
  private accumulator = 0;

  constructor(
    playerId = 'player_local',
    playerName = 'Pioneer',
    options?: { mode?: GameMode; initialState?: WorldState }
  ) {
    this.localPlayerId = playerId;
    this.defaultPlayerName = playerName;
    this.sim = new FactorySimulation(options);
    if (!this.sim.state.players[playerId]) {
      this.sim.dispatch({ type: 'JOIN_PLAYER', playerId, name: playerName });
    }
  }

  public sendCommand(cmd: GameCommand): CommandResult {
    return this.sim.dispatch(cmd);
  }

  public step(dt: number): void {
    // Clamp frame delta to prevent spiral of death when tab is unfocused
    const clamped = Math.min(dt, 0.25);
    this.accumulator += clamped;
    while (this.accumulator >= SIM_FIXED_DT) {
      this.sim.tick(SIM_FIXED_DT);
      this.accumulator -= SIM_FIXED_DT;
    }
  }

  public getWorldState(): WorldState {
    return this.sim.getSnapshot();
  }

  public loadWorldState(nextState: WorldState): void {
    this.accumulator = 0;
    this.sim.loadState(nextState);
    if (!this.sim.state.players[this.localPlayerId]) {
      this.sim.dispatch({
        type: 'JOIN_PLAYER',
        playerId: this.localPlayerId,
        name: this.defaultPlayerName,
      });
    }
  }

  public resetWorld(mode: GameMode, playerName = this.defaultPlayerName): void {
    this.accumulator = 0;
    this.sim = new FactorySimulation({ mode });
    this.sim.dispatch({ type: 'JOIN_PLAYER', playerId: this.localPlayerId, name: playerName });
  }
}
