(function (root) {
  'use strict';

  const FILES = 'abcdefgh';
  const PIECE_NAMES = { k: 'konge', q: 'dronning', r: 'tårn', b: 'løber', n: 'springer', p: 'bonde' };
  const PIECE_SHAPES = {
    p: {
      body: 'M32 8a8 8 0 1 0 0 16a8 8 0 0 0 0-16ZM21 29c-5 5-7 12-7 18 0 3-2 5-5 7h46c-3-2-5-4-5-7 0-6-2-13-7-18-3 3-6 4-11 4s-8-1-11-4Z',
      detail: ['M20 48c7 3 17 3 24 0', 'M24 30c2 2 5 3 8 3s6-1 8-3']
    },
    r: {
      body: 'M15 10h10v8h5v-8h5v8h5v-8h9v16l-5 4v16l7 8H13l7-8V30l-5-4Z',
      detail: ['M20 26h24', 'M22 31h20', 'M20 48h24', 'M32 34v9']
    },
    n: {
      body: 'M15 53c4-8 4-13 3-18-1-6 2-11 8-14l-3-9c8-2 14 2 18 9 6-1 10 2 11 8l-2 11c2 4 4 8 6 13Z',
      detail: ['M31 16c2 4 2 7 1 10', 'M26 33c5-2 10-2 15 0', 'M42 37l-4 6']
    },
    b: {
      body: 'M32 8c-8 5-12 12-11 19 1 5 5 9 10 11l-9 9c-4 3-7 5-11 6h42c-4-1-7-3-11-6l-9-9c5-2 9-6 10-11 1-7-3-14-11-19Z',
      detail: ['M39 15 25 31', 'M24 47c5 2 11 2 16 0', 'M32 39v5']
    },
    q: {
      body: 'M10 16l12 8 4-14 6 12 7-13 4 15 11-8-4 20c-1 5-4 9-8 12l6 8H16l6-8c-4-3-7-7-8-12Z',
      detail: ['M22 42c6 3 14 3 20 0', 'M25 49h14', 'M32 28v8']
    },
    k: {
      body: 'M28 7h8v8h8v7h-8v5c7 3 11 9 11 17 0 3 2 6 6 9H11c4-3 6-6 6-9 0-8 4-14 11-17v-5h-8v-7h8Z',
      detail: ['M20 43c7 3 17 3 24 0', 'M32 30v10', 'M27 48h10']
    }
  };
  const PIECE_ACCENT = { w: '#f8fdff', b: '#a7adb0' };
  const VALUES = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  const KNIGHT_STEPS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const KING_STEPS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  const BISHOP_STEPS = [[-1,-1],[-1,1],[1,-1],[1,1]];
  const ROOK_STEPS = [[-1,0],[0,-1],[0,1],[1,0]];

  function initialState() {
    return fromFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  }

  function fromFEN(fen) {
    const [placement, turn, castling, ep, halfmove, fullmove] = fen.split(' ');
    const board = [];
    for (const row of placement.split('/')) {
      for (const char of row) {
        if (/\d/.test(char)) board.push(...Array(Number(char)).fill(null));
        else board.push(char);
      }
    }
    if (board.length !== 64 || !board.includes('K') || !board.includes('k')) {
      throw new Error('Invalid chess position');
    }
    return {
      board,
      turn,
      castling: castling === '-' ? '' : castling,
      ep: ep === '-' ? -1 : squareIndex(ep),
      halfmove: Number(halfmove),
      fullmove: Number(fullmove),
      lastMove: null
    };
  }

  function cloneState(state) {
    return { ...state, board: state.board.slice(), lastMove: state.lastMove && { ...state.lastMove } };
  }

  function squareIndex(square) {
    return (8 - Number(square[1])) * 8 + FILES.indexOf(square[0]);
  }

  function squareName(index) {
    return FILES[index % 8] + (8 - Math.floor(index / 8));
  }

  function colorOf(piece) {
    return piece === piece.toUpperCase() ? 'w' : 'b';
  }

  function createPieceIcon(piece) {
    const side = colorOf(piece);
    const shape = PIECE_SHAPES[piece.toLowerCase()];
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 64 64');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('chess-icon', side === 'w' ? 'white' : 'black');

    const silhouette = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    silhouette.setAttribute('d', shape.body);
    silhouette.classList.add('piece-silhouette');
    svg.appendChild(silhouette);

    for (const detailPath of shape.detail) {
      const detail = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      detail.setAttribute('d', detailPath);
      detail.classList.add('piece-detail');
      detail.setAttribute('stroke', PIECE_ACCENT[side]);
      svg.appendChild(detail);
    }
    return svg;
  }

  function inside(row, col) {
    return row >= 0 && row < 8 && col >= 0 && col < 8;
  }

  function isAttacked(state, target, byColor) {
    const targetRow = Math.floor(target / 8);
    const targetCol = target % 8;
    for (let from = 0; from < 64; from++) {
      const piece = state.board[from];
      if (!piece || colorOf(piece) !== byColor) continue;
      const kind = piece.toLowerCase();
      const row = Math.floor(from / 8);
      const col = from % 8;

      if (kind === 'p') {
        const step = byColor === 'w' ? -1 : 1;
        if (row + step === targetRow && Math.abs(col - targetCol) === 1) return true;
      } else if (kind === 'n') {
        if (KNIGHT_STEPS.some(([dr, dc]) => row + dr === targetRow && col + dc === targetCol)) return true;
      } else if (kind === 'k') {
        if (Math.max(Math.abs(row - targetRow), Math.abs(col - targetCol)) === 1) return true;
      } else {
        const steps = kind === 'b' ? BISHOP_STEPS : kind === 'r' ? ROOK_STEPS : [...BISHOP_STEPS, ...ROOK_STEPS];
        for (const [dr, dc] of steps) {
          let r = row + dr;
          let c = col + dc;
          while (inside(r, c)) {
            const index = r * 8 + c;
            if (index === target) return true;
            if (state.board[index]) break;
            r += dr;
            c += dc;
          }
        }
      }
    }
    return false;
  }

  function isInCheck(state, color) {
    const king = color === 'w' ? 'K' : 'k';
    const index = state.board.indexOf(king);
    return index === -1 || isAttacked(state, index, color === 'w' ? 'b' : 'w');
  }

  function addPawnMove(moves, from, to, piece, extra = {}) {
    const promotionRow = piece === 'P' ? 0 : 7;
    if (Math.floor(to / 8) === promotionRow) {
      for (const promotion of ['q', 'r', 'b', 'n']) moves.push({ from, to, promotion, ...extra });
    } else {
      moves.push({ from, to, ...extra });
    }
  }

  function pseudoMoves(state, from) {
    const board = state.board;
    const piece = board[from];
    if (!piece || colorOf(piece) !== state.turn) return [];
    const kind = piece.toLowerCase();
    const row = Math.floor(from / 8);
    const col = from % 8;
    const moves = [];
    const addStep = (r, c, extra = {}) => {
      if (!inside(r, c)) return false;
      const to = r * 8 + c;
      const target = board[to];
      if (!target) moves.push({ from, to, ...extra });
      else if (colorOf(target) !== state.turn && target.toLowerCase() !== 'k') {
        moves.push({ from, to, capture: true, ...extra });
      } else return false;
      return !target;
    };

    if (kind === 'p') {
      const direction = state.turn === 'w' ? -1 : 1;
      const startRow = state.turn === 'w' ? 6 : 1;
      const oneRow = row + direction;
      if (inside(oneRow, col) && !board[oneRow * 8 + col]) {
        addPawnMove(moves, from, oneRow * 8 + col, piece);
        const twoRow = row + direction * 2;
        if (row === startRow && !board[twoRow * 8 + col]) {
          moves.push({ from, to: twoRow * 8 + col, doublePawn: true });
        }
      }
      for (const dc of [-1, 1]) {
        const r = row + direction;
        const c = col + dc;
        if (!inside(r, c)) continue;
        const to = r * 8 + c;
        const target = board[to];
        if (target && colorOf(target) !== state.turn && target.toLowerCase() !== 'k') {
          addPawnMove(moves, from, to, piece, { capture: true });
        } else if (to === state.ep) {
          moves.push({ from, to, capture: true, enPassant: true });
        }
      }
    } else if (kind === 'n') {
      for (const [dr, dc] of KNIGHT_STEPS) addStep(row + dr, col + dc);
    } else if (kind === 'k') {
      for (const [dr, dc] of KING_STEPS) addStep(row + dr, col + dc);
      const home = state.turn === 'w' ? 60 : 4;
      const shortRight = state.turn === 'w' ? 'K' : 'k';
      const longRight = state.turn === 'w' ? 'Q' : 'q';
      const enemy = state.turn === 'w' ? 'b' : 'w';
      if (from === home && !isInCheck(state, state.turn)) {
        if (state.castling.includes(shortRight)
          && board[home + 1] === null && board[home + 2] === null
          && board[home + 3] === (state.turn === 'w' ? 'R' : 'r')
          && !isAttacked(state, home + 1, enemy) && !isAttacked(state, home + 2, enemy)) {
          moves.push({ from, to: home + 2, castle: 'king' });
        }
        if (state.castling.includes(longRight)
          && board[home - 1] === null && board[home - 2] === null && board[home - 3] === null
          && board[home - 4] === (state.turn === 'w' ? 'R' : 'r')
          && !isAttacked(state, home - 1, enemy) && !isAttacked(state, home - 2, enemy)) {
          moves.push({ from, to: home - 2, castle: 'queen' });
        }
      }
    } else {
      const steps = kind === 'b' ? BISHOP_STEPS : kind === 'r' ? ROOK_STEPS : [...BISHOP_STEPS, ...ROOK_STEPS];
      for (const [dr, dc] of steps) {
        let r = row + dr;
        let c = col + dc;
        while (inside(r, c)) {
          if (!addStep(r, c)) break;
          r += dr;
          c += dc;
        }
      }
    }
    return moves;
  }

  function legalMoves(state, from = null) {
    const moves = [];
    const first = from === null ? 0 : from;
    const last = from === null ? 63 : from;
    for (let square = first; square <= last; square++) {
      if (state.board[square] && colorOf(state.board[square]) === state.turn) {
        for (const move of pseudoMoves(state, square)) {
          const next = cloneState(state);
          applyMove(next, move);
          if (!isInCheck(next, state.turn)) moves.push(move);
        }
      }
    }
    return moves;
  }

  function applyMove(state, move) {
    const board = state.board;
    const piece = board[move.from];
    const side = colorOf(piece);
    const kind = piece.toLowerCase();
    const captured = move.enPassant ? board[move.to + (side === 'w' ? 8 : -8)] : board[move.to];

    if (kind === 'k') state.castling = state.castling.replace(side === 'w' ? /[KQ]/g : /[kq]/g, '');
    if (move.from === 63 || move.to === 63) state.castling = state.castling.replace('K', '');
    if (move.from === 56 || move.to === 56) state.castling = state.castling.replace('Q', '');
    if (move.from === 7 || move.to === 7) state.castling = state.castling.replace('k', '');
    if (move.from === 0 || move.to === 0) state.castling = state.castling.replace('q', '');

    if (move.enPassant) board[move.to + (side === 'w' ? 8 : -8)] = null;
    board[move.from] = null;
    board[move.to] = move.promotion
      ? (side === 'w' ? move.promotion.toUpperCase() : move.promotion)
      : piece;
    if (move.castle) {
      const rank = side === 'w' ? 7 : 0;
      const rookFrom = rank * 8 + (move.castle === 'king' ? 7 : 0);
      const rookTo = rank * 8 + (move.castle === 'king' ? 5 : 3);
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }

    state.ep = move.doublePawn ? (move.from + move.to) / 2 : -1;
    state.halfmove = kind === 'p' || captured ? 0 : state.halfmove + 1;
    if (side === 'b') state.fullmove += 1;
    state.lastMove = { from: move.from, to: move.to };
    state.turn = side === 'w' ? 'b' : 'w';
    return state;
  }

  function insufficientMaterial(state) {
    const material = state.board.filter(piece => piece && !'Kk'.includes(piece));
    if (material.some(piece => 'pqr'.includes(piece.toLowerCase()))) return false;
    if (material.length <= 1) return true;
    if (material.every(piece => piece.toLowerCase() === 'b')) {
      const bishopSquares = state.board
        .map((piece, index) => piece && piece.toLowerCase() === 'b' ? (Math.floor(index / 8) + index % 8) % 2 : null)
        .filter(square => square !== null);
      return bishopSquares.every(square => square === bishopSquares[0]);
    }
    return false;
  }

  function gameStatus(state, repetitions = 1) {
    const moves = legalMoves(state);
    const check = isInCheck(state, state.turn);
    if (moves.length === 0) {
      return check
        ? { over: true, result: 'checkmate', winner: state.turn === 'w' ? 'b' : 'w', check }
        : { over: true, result: 'stalemate', winner: null, check: false };
    }
    if (state.halfmove >= 100 || insufficientMaterial(state) || repetitions >= 3) {
      return { over: true, result: 'draw', winner: null, check: false };
    }
    return { over: false, result: null, winner: null, check };
  }

  function positionKey(state) {
    const ep = state.ep >= 0 && legalMoves(state).some(move => move.enPassant) ? state.ep : -1;
    return state.board.map(piece => piece || '.').join('') + state.turn + state.castling + ep;
  }

  function evaluate(state) {
    let score = 0;
    for (let index = 0; index < 64; index++) {
      const piece = state.board[index];
      if (!piece) continue;
      const kind = piece.toLowerCase();
      const row = Math.floor(index / 8);
      const col = index % 8;
      const side = colorOf(piece);
      const centerBonus = (14 - Math.abs(2 * row - 7) - Math.abs(2 * col - 7)) * (kind === 'p' ? 1 : 1.6);
      const pawnAdvance = kind === 'p' ? (side === 'w' ? 6 - row : row - 1) * 5 : 0;
      const value = VALUES[kind] + centerBonus + pawnAdvance;
      score += side === 'w' ? value : -value;
    }
    return score;
  }

  function orderedMoves(state, moves) {
    return moves.sort((a, b) => {
      const value = move => (move.capture ? 10 + VALUES[(state.board[move.to] || (move.enPassant ? 'p' : ''))?.toLowerCase()] : 0)
        + (move.promotion ? VALUES[move.promotion] : 0);
      return value(b) - value(a);
    });
  }

  function search(state, depth, alpha, beta, ply) {
    const moves = legalMoves(state);
    const check = isInCheck(state, state.turn);
    if (!moves.length) {
      if (!check) return 0;
      return state.turn === 'w' ? -100000 + ply : 100000 - ply;
    }
    if (state.halfmove >= 100 || insufficientMaterial(state)) return 0;
    if (depth === 0) return evaluate(state);

    const maximizing = state.turn === 'w';
    let best = maximizing ? -Infinity : Infinity;
    for (const move of orderedMoves(state, moves)) {
      const next = applyMove(cloneState(state), move);
      const score = search(next, depth - 1, alpha, beta, ply + 1);
      if (maximizing) {
        best = Math.max(best, score);
        alpha = Math.max(alpha, best);
      } else {
        best = Math.min(best, score);
        beta = Math.min(beta, best);
      }
      if (beta <= alpha) break;
    }
    return best;
  }

  function chooseMove(state, depth = 2) {
    const moves = orderedMoves(state, legalMoves(state));
    if (!moves.length) return null;
    const maximizing = state.turn === 'w';
    let bestScore = maximizing ? -Infinity : Infinity;
    let bestMoves = [];
    for (const move of moves) {
      const next = applyMove(cloneState(state), move);
      const score = search(next, depth, -Infinity, Infinity, 1);
      if (score === bestScore) bestMoves.push(move);
      else if (maximizing ? score > bestScore : score < bestScore) {
        bestScore = score;
        bestMoves = [move];
      }
    }
    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  const engine = { initialState, fromFEN, cloneState, squareIndex, squareName, legalMoves, applyMove, isInCheck, gameStatus, positionKey, chooseMove };
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
  else root.ChessEngine = engine;

  if (typeof document === 'undefined') return;

  const boardElement = document.getElementById('gameBoard');
  if (!boardElement) return;
  const statusElement = document.getElementById('gameStatus');
  const statusDot = document.getElementById('statusDot');
  const hintElement = document.getElementById('gameHint');
  const gameCelebrationElement = document.getElementById('gameCelebration');
  const celebrationAnnouncementElement = document.getElementById('celebrationAnnouncement');
  const moveListElement = document.getElementById('moveList');
  const colorPanel = document.getElementById('colorPanel');
  const undoButton = document.getElementById('undoMove');
  const promotionDialog = document.getElementById('promotionDialog');
  const annotationLayer = document.getElementById('annotationLayer');
  let pendingPromotionMoves = [];
  let state = initialState();
  let mode = 'local';
  let playerColor = 'w';
  let selected = null;
  let selectedMoves = [];
  let history = [];
  let snapshots = [];
  let thinking = false;
  let celebrationTimeout = null;
  let celebrationOverlayTimeout = null;
  let activeCelebrationLayer = null;
  let annotations = [];
  let activeAnnotation = null;
  let touchAnnotationTimer = null;
  let suppressBoardClick = false;

  function repetitions() {
    const key = positionKey(state);
    return snapshots.reduce((count, snapshot) => count + (positionKey(snapshot) === key ? 1 : 0), 0);
  }

  function updateStatus() {
    const status = gameStatus(state, repetitions());
    let text;
    if (status.result === 'checkmate') text = `Skakmat — ${status.winner === 'w' ? 'hvid' : 'sort'} vinder`;
    else if (status.result === 'stalemate') text = 'Pat — remis';
    else if (status.result === 'draw') text = 'Remis';
    else if (thinking) text = 'Computeren tænker…';
    else {
      const side = state.turn === 'w' ? 'Hvid' : 'Sort';
      const computerTurn = mode === 'computer' && state.turn !== playerColor;
      text = `${computerTurn ? 'Computeren' : side}${status.check ? ' — skak!' : 's tur'}`;
    }
    statusElement.textContent = text;
    statusDot.classList.toggle('thinking', thinking);
    statusDot.classList.toggle('finished', status.over);
    hintElement.textContent = status.over
      ? status.result === 'checkmate' ? 'Start et nyt parti for at spille igen.' : 'Partiet er slut. Du kan starte et nyt parti.'
      : mode === 'computer' ? 'Klik på en brik, og vælg derefter et markeret felt.' : 'Klik på en brik, og vælg derefter et af de markerede felter.';
    undoButton.disabled = history.length === 0 || thinking;
    undoButton.style.opacity = undoButton.disabled ? '.5' : '1';
    return status;
  }

  function renderHistory() {
    moveListElement.innerHTML = '';
    if (!history.length) {
      const empty = document.createElement('span');
      empty.className = 'move-empty';
      empty.textContent = 'Trækkene vises her.';
      moveListElement.appendChild(empty);
      return;
    }
    for (let i = 0; i < history.length; i += 2) {
      const row = document.createElement('div');
      row.className = 'move-row';
      const number = document.createElement('span');
      number.className = 'move-number';
      number.textContent = `${Math.floor(i / 2) + 1}.`;
      const white = document.createElement('span');
      white.textContent = history[i];
      row.append(number, white);
      if (history[i + 1]) {
        const black = document.createElement('span');
        black.textContent = history[i + 1];
        row.appendChild(black);
      }
      moveListElement.appendChild(row);
    }
    moveListElement.scrollTop = moveListElement.scrollHeight;
  }

  function renderBoard() {
    boardElement.innerHTML = '';
    const gameState = gameStatus(state, repetitions());
    const checkedKing = gameState.check ? state.board.indexOf(state.turn === 'w' ? 'K' : 'k') : -1;
    const flipped = mode === 'computer' && playerColor === 'b';
    for (let displayIndex = 0; displayIndex < 64; displayIndex++) {
      const index = flipped ? 63 - displayIndex : displayIndex;
      const row = Math.floor(displayIndex / 8);
      const col = displayIndex % 8;
      const piece = state.board[index];
      const square = document.createElement('button');
      square.type = 'button';
      square.className = `game-square ${(row + col) % 2 ? 'dark' : 'light'}`;
      square.dataset.square = String(index);
      square.setAttribute('role', 'gridcell');
      square.setAttribute('aria-pressed', String(selected === index));
      square.setAttribute('aria-label', `${piece ? `${colorOf(piece) === 'w' ? 'Hvid' : 'Sort'} ${PIECE_NAMES[piece.toLowerCase()]}, ` : ''}${squareName(index)}`);
      if (index === selected) square.classList.add('selected');
      if (state.lastMove && (index === state.lastMove.from || index === state.lastMove.to)) square.classList.add('last-move');
      if (index === checkedKing) square.classList.add('in-check');
      const legalMove = selectedMoves.find(move => move.to === index);
      if (legalMove) {
        square.classList.add('legal');
        if (legalMove.capture || legalMove.enPassant) square.classList.add('capture');
      }
      if (piece) {
        const pieceElement = document.createElement('span');
        pieceElement.className = `game-piece ${colorOf(piece) === 'w' ? 'white' : 'black'}`;
        pieceElement.appendChild(createPieceIcon(piece));
        square.appendChild(pieceElement);
      }
      square.addEventListener('click', onSquareClick);
      boardElement.appendChild(square);
    }
    renderAnnotations();
  }

  function displayCoordinates(index) {
    const flipped = mode === 'computer' && playerColor === 'b';
    const row = Math.floor(index / 8);
    const col = index % 8;
    return flipped ? { row: 7 - row, col: 7 - col } : { row, col };
  }

  function renderAnnotations(preview = null) {
    const bounds = annotationLayer.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    annotationLayer.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    annotationLayer.replaceChildren();

    const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    const marker = document.createElementNS('http://www.w3.org/2000/svg', 'marker');
    marker.setAttribute('id', 'annotationArrowHead');
    marker.setAttribute('viewBox', '0 0 10 10');
    marker.setAttribute('refX', '8');
    marker.setAttribute('refY', '5');
    marker.setAttribute('markerWidth', '8');
    marker.setAttribute('markerHeight', '8');
    marker.setAttribute('orient', 'auto-start-reverse');
    const tip = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    tip.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
    tip.setAttribute('class', 'annotation-arrowhead');
    marker.appendChild(tip);
    defs.appendChild(marker);
    annotationLayer.appendChild(defs);

    const center = index => {
      const coordinates = displayCoordinates(index);
      return {
        x: (coordinates.col + .5) * bounds.width / 8,
        y: (coordinates.row + .5) * bounds.height / 8,
        size: Math.min(bounds.width, bounds.height) / 8
      };
    };

    const draw = (annotation, isPreview = false) => {
      const start = center(annotation.from);
      if (annotation.circle || annotation.from === annotation.to) {
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', String(start.x));
        circle.setAttribute('cy', String(start.y));
        circle.setAttribute('r', String(start.size * .43));
        circle.setAttribute('class', `board-circle${isPreview ? ' preview' : ''}`);
        annotationLayer.appendChild(circle);
        return;
      }
      const end = center(annotation.to);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', String(start.x));
      line.setAttribute('y1', String(start.y));
      line.setAttribute('x2', String(end.x));
      line.setAttribute('y2', String(end.y));
      line.setAttribute('marker-end', 'url(#annotationArrowHead)');
      line.setAttribute('class', `board-annotation${isPreview ? ' preview' : ''}`);
      annotationLayer.appendChild(line);
    };

    annotations.forEach(annotation => draw(annotation));
    if (preview) draw(preview, true);
  }

  function squareAtPoint(x, y) {
    const target = document.elementFromPoint(x, y);
    const square = target && target.closest('.game-square');
    return square ? Number(square.dataset.square) : null;
  }

  function beginAnnotation(event, square) {
    activeAnnotation = {
      pointerId: event.pointerId,
      from: square,
      to: square,
      suppressClick: event.pointerType === 'touch' || event.button === 0
    };
    renderAnnotations(activeAnnotation);
  }

  function updateAnnotation(event) {
    if (!activeAnnotation || activeAnnotation.pointerId !== event.pointerId) return;
    const square = squareAtPoint(event.clientX, event.clientY);
    if (square !== null) {
      activeAnnotation.to = square;
      renderAnnotations(activeAnnotation);
    }
  }

  function finishAnnotation(event) {
    window.clearTimeout(touchAnnotationTimer);
    touchAnnotationTimer = null;
    if (!activeAnnotation || activeAnnotation.pointerId !== event.pointerId) return;
    updateAnnotation(event);
    const completed = activeAnnotation;
    activeAnnotation = null;
    if (completed.to !== null) {
      const existing = annotations.findIndex(annotation =>
        annotation.from === completed.from && annotation.to === completed.to);
      if (existing >= 0) annotations.splice(existing, 1);
      else annotations.push({ from: completed.from, to: completed.to });
    }
    if (completed.suppressClick) {
      suppressBoardClick = true;
      window.setTimeout(() => { suppressBoardClick = false; }, 500);
    }
    renderAnnotations();
  }

  function clearAnnotations() {
    annotations = [];
    renderAnnotations();
  }

  function openPromotionChoice(moves) {
    pendingPromotionMoves = moves;
    const side = state.turn;
    document.querySelectorAll('[data-promotion-choice]').forEach(button => {
      const type = button.dataset.promotionChoice;
      const icon = button.querySelector('.promotion-icon');
      icon.innerHTML = '';
      icon.appendChild(createPieceIcon(side === 'w' ? type.toUpperCase() : type));
    });
    promotionDialog.showModal();
  }

  function recordMove(move) {
    let notation;
    if (move.castle === 'king') notation = 'O-O';
    else if (move.castle === 'queen') notation = 'O-O-O';
    else notation = `${squareName(move.from)}${move.capture ? '×' : '–'}${squareName(move.to)}${move.promotion ? `=${move.promotion.toUpperCase()}` : ''}`;
    history.push(notation);
  }

  function celebrate(castleSide) {
    const longCastle = castleSide === 'queen';
    const message = longCastle ? 'LANG ROKADE — PARTY! 🎉' : 'KORT ROKADE! 🎆';
    const announcement = longCastle ? 'Lang rokade! Party-effekter!' : 'Kort rokade! Fyrværkeri!';
    const colors = ['#ffd166', '#ff6b6b', '#68d391', '#63b3ed', '#c084fc', '#fffdf7'];
    window.clearTimeout(celebrationOverlayTimeout);
    if (activeCelebrationLayer) activeCelebrationLayer.remove();
    const layer = document.createElement('div');
    layer.className = 'celebration';
    layer.dataset.effect = longCastle ? 'long-castle' : 'short-castle';
    layer.setAttribute('aria-hidden', 'true');

    const burstCount = longCastle ? 4 : 2;
    for (let burstIndex = 0; burstIndex < burstCount; burstIndex++) {
      const centerX = 15 + Math.random() * 70;
      const centerY = 18 + Math.random() * 42;
      const sparkCount = longCastle ? 22 : 18;
      for (let sparkIndex = 0; sparkIndex < sparkCount; sparkIndex++) {
        const angle = (Math.PI * 2 * sparkIndex) / sparkCount + Math.random() * .12;
        const distance = 55 + Math.random() * (longCastle ? 105 : 85);
        const spark = document.createElement('span');
        spark.className = 'firework-spark';
        spark.style.left = `${centerX}%`;
        spark.style.top = `${centerY}%`;
        spark.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
        spark.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
        spark.style.setProperty('--spark-color', colors[Math.floor(Math.random() * colors.length)]);
        spark.style.setProperty('--delay', `${burstIndex * .14}s`);
        layer.appendChild(spark);
      }
    }

    if (longCastle) {
      for (let index = 0; index < 90; index++) {
        const confetti = document.createElement('span');
        confetti.className = 'party-confetti';
        confetti.style.left = `${Math.random() * 100}%`;
        confetti.style.setProperty('--piece-width', `${5 + Math.random() * 8}px`);
        confetti.style.setProperty('--piece-height', `${8 + Math.random() * 12}px`);
        confetti.style.setProperty('--piece-color', colors[Math.floor(Math.random() * colors.length)]);
        confetti.style.setProperty('--piece-radius', Math.random() > .65 ? '50%' : '1px');
        confetti.style.setProperty('--drift', `${Math.random() * 180 - 90}px`);
        confetti.style.setProperty('--spin', `${Math.random() * 900 - 450}deg`);
        confetti.style.setProperty('--duration', `${2.5 + Math.random() * 2}s`);
        confetti.style.setProperty('--delay', `${Math.random() * .8}s`);
        layer.appendChild(confetti);
      }
    }

    const banner = document.createElement('div');
    banner.className = `celebration-banner ${longCastle ? 'party-banner' : 'firework-banner'}`;
    banner.textContent = message;
    layer.appendChild(banner);

    document.body.appendChild(layer);
    activeCelebrationLayer = layer;
    celebrationAnnouncementElement.textContent = announcement;
    gameCelebrationElement.textContent = message;
    gameCelebrationElement.classList.remove('hidden');
    gameCelebrationElement.classList.toggle('party', longCastle);
    window.clearTimeout(celebrationTimeout);
    celebrationTimeout = window.setTimeout(() => {
      if (gameCelebrationElement.textContent === message) {
        gameCelebrationElement.textContent = '';
        gameCelebrationElement.classList.add('hidden');
        gameCelebrationElement.classList.remove('party');
      }
    }, 10000);
    celebrationOverlayTimeout = window.setTimeout(() => {
      layer.remove();
      if (activeCelebrationLayer === layer) activeCelebrationLayer = null;
      if (celebrationAnnouncementElement.textContent === announcement) celebrationAnnouncementElement.textContent = '';
    }, longCastle ? 9000 : 7600);
  }

  function playMove(move) {
    recordMove(move);
    state = applyMove(cloneState(state), move);
    snapshots.push(cloneState(state));
    if (move.castle) celebrate(move.castle);
    selected = null;
    selectedMoves = [];
    renderHistory();
    const status = updateStatus();
    renderBoard();
    if (!status.over && mode === 'computer' && state.turn !== playerColor) {
      thinking = true;
      updateStatus();
      window.setTimeout(makeComputerMove, 80);
    }
  }

  function onSquareClick(event) {
    if (thinking || gameStatus(state, repetitions()).over || (mode === 'computer' && state.turn !== playerColor)) return;
    clearAnnotations();
    const index = Number(event.currentTarget.dataset.square);
    const destinationMoves = selectedMoves.filter(move => move.to === index);
    if (destinationMoves.length) {
      if (destinationMoves.some(move => move.promotion)) {
        openPromotionChoice(destinationMoves);
        return;
      }
      playMove(destinationMoves[0]);
      return;
    }
    const piece = state.board[index];
    if (piece && colorOf(piece) === state.turn) {
      selected = index;
      selectedMoves = legalMoves(state, index);
      renderBoard();
    } else {
      selected = null;
      selectedMoves = [];
      renderBoard();
    }
  }

  function makeComputerMove() {
    if (mode !== 'computer' || state.turn === playerColor) {
      thinking = false;
      updateStatus();
      return;
    }
    const move = chooseMove(state, 2);
    thinking = false;
    if (move) playMove(move);
    else updateStatus();
  }

  function startNewGame() {
    if (promotionDialog.open) promotionDialog.close();
    pendingPromotionMoves = [];
    clearAnnotations();
    window.clearTimeout(celebrationTimeout);
    window.clearTimeout(celebrationOverlayTimeout);
    if (activeCelebrationLayer) activeCelebrationLayer.remove();
    activeCelebrationLayer = null;
    celebrationAnnouncementElement.textContent = '';
    gameCelebrationElement.textContent = '';
    gameCelebrationElement.classList.add('hidden');
    gameCelebrationElement.classList.remove('party');
    state = initialState();
    selected = null;
    selectedMoves = [];
    history = [];
    snapshots = [cloneState(state)];
    thinking = false;
    renderHistory();
    updateStatus();
    renderBoard();
    if (mode === 'computer' && playerColor === 'b') {
      thinking = true;
      updateStatus();
      window.setTimeout(makeComputerMove, 80);
    }
  }

  document.querySelectorAll('[data-mode]').forEach(button => {
    button.addEventListener('click', () => {
      mode = button.dataset.mode;
      document.querySelectorAll('[data-mode]').forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      colorPanel.classList.toggle('hidden', mode !== 'computer');
      startNewGame();
    });
  });

  document.querySelectorAll('[data-color]').forEach(button => {
    button.addEventListener('click', () => {
      playerColor = button.dataset.color;
      document.querySelectorAll('[data-color]').forEach(item => {
        const active = item === button;
        item.classList.toggle('active', active);
        item.setAttribute('aria-pressed', String(active));
      });
      startNewGame();
    });
  });

  document.getElementById('newGame').addEventListener('click', startNewGame);
  document.getElementById('clearAnnotations').addEventListener('click', clearAnnotations);
  boardElement.addEventListener('contextmenu', event => event.preventDefault());
  boardElement.addEventListener('click', event => {
    if (suppressBoardClick) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  boardElement.addEventListener('pointerdown', event => {
    const square = event.target.closest('.game-square');
    if (!square) return;
    if (event.pointerType === 'touch') {
      window.clearTimeout(touchAnnotationTimer);
      touchAnnotationTimer = window.setTimeout(() => {
        beginAnnotation(event, Number(square.dataset.square));
      }, 320);
      return;
    }
    const rightDrag = event.button === 2;
    const shiftedDrag = event.button === 0 && event.shiftKey;
    if (!rightDrag && !shiftedDrag) return;
    event.preventDefault();
    beginAnnotation(event, Number(square.dataset.square));
  });
  window.addEventListener('pointermove', event => {
    if (!activeAnnotation || activeAnnotation.pointerId !== event.pointerId) return;
    event.preventDefault();
    updateAnnotation(event);
  }, { passive: false });
  window.addEventListener('pointerup', finishAnnotation);
  window.addEventListener('pointercancel', event => {
    window.clearTimeout(touchAnnotationTimer);
    touchAnnotationTimer = null;
    if (activeAnnotation && activeAnnotation.pointerId === event.pointerId) {
      activeAnnotation = null;
      renderAnnotations();
    }
  });
  window.addEventListener('resize', () => renderAnnotations());
  document.querySelectorAll('[data-promotion-choice]').forEach(button => {
    button.addEventListener('click', () => {
      const move = pendingPromotionMoves.find(candidate => candidate.promotion === button.dataset.promotionChoice);
      if (!move) return;
      pendingPromotionMoves = [];
      promotionDialog.close();
      playMove(move);
    });
  });
  promotionDialog.addEventListener('cancel', () => {
    pendingPromotionMoves = [];
    selected = null;
    selectedMoves = [];
    renderBoard();
  });
  undoButton.addEventListener('click', () => {
    if (thinking || !history.length) return;
    do {
      history.pop();
      snapshots.pop();
      state = cloneState(snapshots[snapshots.length - 1]);
      if (mode === 'local' || !history.length || state.turn === playerColor) break;
    } while (history.length);
    selected = null;
    selectedMoves = [];
    renderHistory();
    updateStatus();
    renderBoard();
  });

  startNewGame();
})(typeof window === 'undefined' ? globalThis : window);
