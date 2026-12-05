# Claude.md - AI Assistant Context for Hanafuda

## Architecture Rules (read first)
**Authoritative guide:** `docs/architecture.md`, which covers layers, rules A1–A10, where code goes, change classes, extension playbooks and the roadmap. The rules are enforced by `npm run check:arch` (part of `npm run build` and CI). Budgets only move **down**.

- **`main.js` is an orchestrator.** New behaviour goes into a module (`src/ui/`, `src/game/`, `src/modes/`), never into `main.js` (A1).
- **One source of truth per decision.** Rule numbers go in data tables (`src/data/`, or `YAKU_POINTS` in `Yaku.js`). Koi-koi round end and multipliers are decided in one place (A4, A6).
- **No mode branches** (`mode === 'sakura'`, `isSakuraMode`) outside `src/modes/` (A2). **No DOM/storage** in `src/game/` (A3).
- **Seat-indexed state**, not `player === 'player' ? … : …` (A5). **Render layers** are `RENDER_LAYERS` constants, written only through `Card3D.setLayer` (A7, ADR 0005).
- **Player-facing text** goes in copy keys (`src/data/copy.js`, `say(game, key, params)`; ADR 0004), not inline `this.message = '...'` (A8). Use **`debugLogger`**, not `console.log` (A9).
- **Rules changes ship with tests** in `tests/` (`npm test`, `node --test`) (A10).
- **If a budget fails:** move the code to the right module (Path A/B in `docs/architecture.md`). Never raise a pattern budget. Never raise the `main.js` budget.
- One change class per PR, linked to its issue. Contract changes need an ADR in `docs/adr/`. **Claude merges only after CI is green on the final commit and a fresh independent reviewer (`.claude/agents/independent-reviewer.md`) returns `VERDICT: APPROVE` on that commit. Fixes after CHANGES REQUESTED need a new review.**

## Project Overview
A web-based Hanafuda card game framework with 5 game modes (Koi-Koi, Sakura, Hachi-Hachi, Match, Shop) that share rendering, animation and core systems. The codebase is partway through the hardening roadmap in `docs/architecture.md`. Follow the rules for all new code; existing violations are tracked by the ratchet counters.

## Codebase Architecture

### Core Systems
- **Game Logic**: `/src/game/` - Pure game state management with 5 game mode implementations
  - **Game modes:** KoiKoi.js, Sakura.js, HachiHachi.js, MatchGame.js, KoiKoiShop.js
  - **Shared utilities:** Deck.js (source of truth for deck), GameOptions.js, Card value helpers
  - **Scoring/Yaku:** Yaku.js (Koi-Koi), SakuraYaku.js (Sakura), Teyaku.js + Dekiyaku.js (Hachi-Hachi)
  - **AI:** AdvancedAI.js (Koi-Koi), HachiHachiAI.js (Hachi-Hachi)

- **Rendering**: `/src/rendering/` - Canvas-based rendering with 3D animation support
  - Renderer.js (main canvas controller)
  - CardRenderer.js (individual card drawing)

- **3D Animation**: `/src/utils/` - Modern card animation and positioning
  - **Primary system:** Card3DManager.js (zone-based card state), Card3D.js (individual card 3D state)
  - **Layout:** LayoutManager.js (zone positioning configs)
  - **Utilities:** DebugLogger.js, AudioManager.js, GameStateValidator.js

- **Data Layer**: `/src/data/` - Single source of truth for game data
  - **cards.js** (CRITICAL): All 48 hanafuda cards defined with full metadata (id, month, type, name, etc.)
  - **cardBacks.js**: Card back designs

- **Main Loop**: `/src/main.js` - Game controller and orchestrator (~4,900 lines; being thinned out in roadmap phases 3–6, file budget enforced)
  - Mode switching via the registry (`src/modes/registry.js`, ADR 0003)
  - Event handling
  - Subscribes to game events (`game.on(GAME_EVENTS.X, handler)`, `src/game/events.js`)
  - Game state synchronization

### Key Design Patterns

#### 3D Animation System
- **Fixed Grid Positions**: Field cards occupy fixed 8-slot grid, empty slots stay empty
- **Zone-Based Layout**: Cards belong to zones (deck, field, playerHand, opponentHand, playerTrick, opponentTrick)
- **Tween Animations**: Use deterministic tweens, not spring physics for predictable movement
- **Grid Slot Tracking**: Field cards have `gridSlot` property to maintain fixed positions

#### Game State Flow
```
select_hand → select_field → drawing → (show_drawn|select_drawn_match) → opponent_turn
```

#### Dual Animation Systems
- **Legacy (2D)**: `animatingCards` array, manual position tracking
- **Modern (3D)**: Card3DManager automatically syncs with game state changes
- Both can coexist; 3D enabled via `this.use3DSystem` flag

## Data Layer Best Practices

### Single Source of Truth: cards.js
**CRITICAL:** All card references MUST come from `/src/data/cards.js` (HANAFUDA_DECK export).

✅ **Correct pattern:**
```javascript
import { HANAFUDA_DECK, CARD_TYPES } from '../data/cards.js';
const card = HANAFUDA_DECK[cardId];
const isBright = card.type === CARD_TYPES.BRIGHT;
```

❌ **Never hardcode card data:**
```javascript
// WRONG - Don't do this
const brightCards = [1, 2, 3, 4, 5];
if (cardId === 1) { /* it's January bright */ }
```

**Card metadata available:**
```javascript
{
  id: number,           // 0-47
  month: number,        // 1-12
  name: string,         // Internal name for logs (e.g., "April - ribbon")
  type: string,         // 'bright' | 'ribbon' | 'animal' | 'chaff'
  suit: string,         // Synonym for type
  displayName: string   // Player-facing name (e.g., "Pine Crane"); use cardName(card) from copy.js
}
```

**Usage patterns:**
- Always import HANAFUDA_DECK from cards.js
- Use card.type for comparisons, never magic IDs
- Reference CARD_TYPES enum for type constants
- Never duplicate card data in game logic files

---

## Fixed Position Philosophy
The 3D system uses **fixed grid positions**:
- Field cards occupy fixed slots (0-7)
- Empty slots remain empty when cards are matched
- New cards fill first available slot from top-left
- NO dynamic centering or sliding cards together
- Trick piles, deck, yaku info all use fixed zone positions

## Critical Best Practices

### Card Data (Highest Priority)
✅ **DO:**
```javascript
import { HANAFUDA_DECK, CARD_TYPES } from '../data/cards.js';
// Reference cards by ID from HANAFUDA_DECK
const cardData = HANAFUDA_DECK[cardId];
if (cardData.type === CARD_TYPES.BRIGHT) { /* ... */ }
```

❌ **DON'T:**
```javascript
// Hardcoded card lists
const brightCardIds = [1, 2, 3, 4, 5];
// Card data scattered across files
const cardNames = { 1: "Pine Crane", 2: "Plum Warbler" };
// Magic ID checks
if (cardId >= 1 && cardId <= 5) { /* it's a bright */ }
```

### Animation System
✅ **DO:**
- Use Card3DManager exclusively: `card3DManager.moveCardToZone(cardId, zone, duration)`
- Call `initializeFromGameState()` after game state changes
- Use debugLogger for animation events

❌ **DON'T:**
- Use animationQueue (legacy, deprecated)
- Manually set card positions outside Card3DManager
- Use spring physics for zone transitions (use tweens)
- Calculate positions based on card array length

### Rendering
✅ **DO:**
- Use Renderer.render3D() path exclusively
- Check for both KoiKoi and non-KoiKoi modes when rendering yaku
- Use LayoutManager zones for positioning

❌ **DON'T:**
- Use legacy 2D animation paths
- Hardcode card positions
- Calculate positions from viewport dimensions directly

## Game Domain Context

### Hanafuda Terms
- **Trick/Captured**: Cards won by a player (shown in right corner piles)
- **Field**: Center 8 cards available for matching
- **Yaku**: Scoring combinations (like poker hands)
- **Koi-Koi**: "Continue" - player chooses to keep playing for more points
- **Shobu**: "Stop" - player ends the round and wins with their current points
- **Bomb card**: Special rule - 4 of same month in hand

### Koi-Koi Rules (IMPORTANT)
**Winner Determination** (Winner-Take-All):
- Only ONE player scores per round (unless "both players score" is enabled)
- Winner is determined by who ends the round:
  1. Shobu caller wins immediately
  2. Player who calls koi-koi and improves wins (no multiplier)
  3. Player who scores after opponent's koi-koi wins (with 2× multiplier)
  4. Deck exhaustion: player with yaku wins (or both score if both have yaku)
- **NEVER compare scores** to determine winner!

**2× Multiplier**:
- Only applies if OPPONENT called koi-koi and YOU scored after
- Does NOT apply if you call koi-koi yourself

**Koi-Koi Penalty**:
- If you call koi-koi but don't improve (via new captures), you lose all points

### Game Phases
- `select_hand`: Player choosing card from hand
- `select_field`: Player choosing field card to match
- `drawing`: Drawing from deck
- `show_drawn`: Brief display of drawn card
- `select_drawn_match`: Player choosing which field card to match with drawn card
- `opponent_*`: Opponent's turn variations

## Testing & Verification

### How to Test Changes
```bash
npm test               # unit tests (node --test, tests/**/*.test.js)
npm run check:arch     # architecture ratchet (add --report for the full violation list)
npm run build          # ratchet + tests + vite build (same as CI)
npm run dev            # manual testing at http://localhost:3000/hanafuda/
```

### What to Check
- [ ] Cards animate smoothly from origin to destination
- [ ] Empty field positions remain empty
- [ ] Cards flip face-up when drawn from deck
- [ ] Fixed positions maintained (no sliding/centering)
- [ ] Both players' trick piles work correctly
- [ ] Hover interactions work (deck, trick piles)

## Debug Tools

### Debug Logger Categories
```javascript
debugLogger.log('3dCards', message, data)    // 3D system events
debugLogger.log('animation', message, data)   // Animation events
debugLogger.log('gameState', message, data)   // Game logic events
```

### Console Commands
- Enable debug output in DebugLogger.js: Set categories to `true`

## Animation System Details

### Card3D Object Properties
```javascript
{
  x, y, z: number              // Current 3D position
  homePosition: {x, y, z}      // Target "home" position in zone
  homeZone: string             // Current zone name
  previousZone: string         // Used for animation transitions
  gridSlot: number             // Fixed slot index (field cards only)
  animationMode: string        // 'idle', 'tween', 'spring', 'physics'
  faceUp: number              // 0-1, face orientation
  targetFaceUp: number        // Target face orientation
}
```

### Layout Manager Zone Configs
Each zone has:
- `type`: 'stack', 'row', 'grid', 'fan', 'arc', 'pile' (trick piles: last 3 captured visible, newest on top, #176)
- `position` or `anchorPoint`: Fixed position in viewport
- `spacing`: Distance between cards
- `faceUp`: 0 (face down) or 1 (face up)
- `renderLayer`: Drawing order (higher = drawn later)
- `useFixedPositions`: For field grid (maintains empty slots)

### Animation Timing
- Card movement: 300-800ms (distance-based)
- Flip animation: Automatic, smooth transition
- Match pause: 400ms to observe match
- Phase transitions: Handled by game logic timing

## Hachi-Hachi (88) Game Rules and Implementation

### Overview
Hachi-Hachi is a 3-player hanafuda gambling game where the goal is to accumulate the most card points. The name comes from the par value of 88 - each third of the 264 total card points in the deck.

### Game Flow
1. **Dealing**: Dealer distributes 8 cards to each player + 8 to field (4 at a time)
2. **Teyaku Declaration**: Players declare hand combinations (teyaku) - settled via direct payments
3. **Main Play**: Players play cards and capture field cards, earning deck yaku
4. **Shoubu/Sage Decision**: Player with highest score decides to end (Shoubu) or continue (Sage)
5. **Round End**: Round winner determined, scores calculated with multipliers

### Teyaku (Hand Combinations)
Scoring combinations held at start of round:

**Group A (Common)**:
- All Chaff: 4 kan
- All Bright: 7 kan
- All Animal: 5 kan
- All Ribbon: 5 kan
- Triplet: 2 kan
- Two Brights: 3 kan
- Flush (5+ same type): 4 kan

**Group B (Advanced)**:
- Four Three (specific suit distribution): 20 kan
- Three Poetry Red Ribbons: 7 kan
- Three Inro: 6 kan
- Three Sake Cup: 6 kan
- Blue Ribbons: 4 kan
- Willow Combination: 20 kan (special)

### Teyaku Payment Rule (CRITICAL)
**Each player WITH teyaku collects their teyaku value from EACH OTHER PLAYER individually.**

Example (Small Field, 1× multiplier):
- You: No teyaku (0 kan)
- Opponent 1: One Bright (4 kan)
- Opponent 2: Red (2 kan)

**Payments:**
- Opp1 collects 4 kan from You
- Opp1 collects 4 kan from Opp2
- Opp2 collects 2 kan from You
- Opp2 collects 2 kan from Opp1

**Net Settlement:**
- You: -4 (to Opp1) -2 (to Opp2) = **-6 kan**
- Opp1: +4 (from You) -2 (to Opp2) +4 (from Opp2) = **+6 kan**
- Opp2: +2 (from You) -4 (to Opp1) +2 (from Opp1) = **0 kan**

### Field Multiplier
Applied to ALL scoring (teyaku, dekiyaku, and card point differences):
- **1× (Small Field)**: No bright cards on field
- **2× (Large Field / Big Deal)**: Bright cards from Pine (1), Cherry Blossom (3), or Eulalia/Moon (8) on field
- **4× (Grand Field / Great Deal)**: Bright cards from Willow (11) or Paulownia (12) on field

Priority: If multiple bright cards are present, use the highest multiplier (4× takes precedence over 2×).

The multiplier is applied **during calculation** (value × multiplier), not after settlement. It affects teyaku payments, dekiyaku values, and card point differences equally.

### Dekiyaku (Captured Combinations)
Scoring combinations formed by captured cards during play (source of truth: `DEKIYAKU_POINTS` in `src/game/Dekiyaku.js`; only the highest brights yaku counts):
- Five Brights: 12 kan
- Four Brights: 10 kan
- Three Brights: 8 kan
- Seven Ribbons: 10 kan
- Poetry Ribbons: 5 kan
- Blue Ribbons: 7 kan
- Boar-Deer-Butterfly: 7 kan
- Animal Pairs: 1 kan each (max 3 for total 3 kan)

### Par Value Scoring
Card points are calculated as: (Total captured points - 88) × Field Multiplier

Example:
- Player captured 120 points: (120 - 88) × 1 = 32 kan
- Player captured 80 points: (80 - 88) × 1 = -8 kan

### Implementation Notes
- Teyaku payment grid shown immediately after dealing (teaching moment)
- Field multiplier calculated from field state before play begins
- All point values recalculated if field multiplier changes (should not happen mid-round)
- Zero-sum principle: All payments sum to 0 each round

---
