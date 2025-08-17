document.addEventListener('DOMContentLoaded', () => {
            // --- DOM Elements ---
            const gameContainer = document.getElementById('game-container');
            const gameBoard = document.getElementById('game-board');
            const unitsContainer = document.getElementById('units-container');
            const playerHandContainer = document.getElementById('player-hand');
            const playerEnergyBar = document.getElementById('player-energy-bar');
            const opponentEnergyBar = document.getElementById('opponent-energy-bar');
            const timerDisplay = document.getElementById('timer-display');
            const loadingModal = document.getElementById('loading-modal');
            const draftModal = document.getElementById('draft-modal');
            const draftTitle = document.getElementById('draft-title');
            const draftOptions = document.getElementById('draft-options');
            const geminiTipButton = document.getElementById('gemini-tip-button');
            const geminiAnalysisButton = document.getElementById('gemini-analysis-button');
            const tipModal = document.getElementById('tip-modal');
            const tipTitle = document.getElementById('tip-title');
            const tipReason = document.getElementById('tip-reason');
            const closeTipButton = document.getElementById('close-tip-button');
            const gameOverModal = document.getElementById('game-over-modal');
            const gameOverText = document.getElementById('game-over-text');
            const restartButton = document.getElementById('restart-button');
            const geminiPostGameButton = document.getElementById('gemini-post-game-button');

            // --- Game Config ---
            const POKEMON_COUNT = 50;
            const MAX_ENERGY = 10;
            const STARTING_ENERGY = 5;
            const DECK_SIZE = 8;
            const HAND_SIZE = 4;
            const TOWER_HP = 1000;
            const KING_TOWER_HP = 2000;
            const GAME_TICK_MS = 100;
            const GAME_DURATION_S = 120; // 2 minutes
            const SUDDEN_DEATH_S = 60; // 1 minute

            // --- Game State ---
            let pokemonCardPool = [];
            let player = {};
            let opponent = {};
            let activeUnits = [];
            let gameLoopInterval = null;
            let energyInterval = null;
            let aiInterval = null;
            let timerInterval = null;
            let gameTimer = GAME_DURATION_S;
            let isSuddenDeath = false;
            let gameResult = '';
            let unitIdCounter = 0;
            let draggedCardIndex = null;
            let draggedCardGhost = null;
            let currentDraftChoices = [];
            let activeStructures = [];

            // --- Type & Attack Definitions ---
            const typeChart = {
                normal: { weak: ['fighting'], immune: ['ghost'] },
                fire: { strong: ['grass', 'ice', 'bug', 'steel'], weak: ['fire', 'water', 'rock', 'dragon'] },
                water: { strong: ['fire', 'ground', 'rock'], weak: ['water', 'grass', 'dragon'] },
                grass: { strong: ['water', 'ground', 'rock'], weak: ['fire', 'grass', 'poison', 'flying', 'bug', 'dragon', 'steel'] },
                electric: { strong: ['water', 'flying'], weak: ['electric', 'grass', 'dragon'], immune: ['ground'] },
                ice: { strong: ['grass', 'ground', 'flying', 'dragon'], weak: ['fire', 'water', 'ice', 'steel'] },
                fighting: { strong: ['normal', 'ice', 'rock', 'dark', 'steel'], weak: ['poison', 'flying', 'psychic', 'bug', 'fairy'], immune: ['ghost'] },
                poison: { strong: ['grass', 'fairy'], weak: ['poison', 'ground', 'rock', 'ghost'], immune: ['steel'] },
                ground: { strong: ['fire', 'electric', 'poison', 'rock', 'steel'], weak: ['grass', 'bug'], immune: ['flying'] },
                flying: { strong: ['grass', 'fighting', 'bug'], weak: ['electric', 'rock', 'steel'] },
                psychic: { strong: ['fighting', 'poison'], weak: ['psychic', 'steel'], immune: ['dark'] },
                bug: { strong: ['grass', 'psychic', 'dark'], weak: ['fire', 'fighting', 'poison', 'flying', 'ghost', 'steel', 'fairy'] },
                rock: { strong: ['fire', 'ice', 'flying', 'bug'], weak: ['fighting', 'ground', 'steel'] },
                ghost: { strong: ['psychic', 'ghost'], weak: ['dark'], immune: ['normal'] },
                dragon: { strong: ['dragon'], weak: ['steel'], immune: ['fairy'] },
                dark: { strong: ['psychic', 'ghost'], weak: ['fighting', 'dark', 'fairy'] },
                steel: { strong: ['ice', 'rock', 'fairy'], weak: ['fire', 'water', 'electric', 'steel'] },
                fairy: { strong: ['fighting', 'dragon', 'dark'], weak: ['fire', 'poison', 'steel'] }
            };
            const pokemonRoles = {
                snorlax: 'building-focused', golem: 'building-focused', onix: 'building-focused',
                graveler: 'splash', weezing: 'splash', electrode: 'splash',
                pikachu: 'ranged', starmie: 'ranged', alakazam: 'ranged',
                charizard: 'flying', pidgeot: 'flying', dragonite: 'flying',
                rattata: 'horde', zubat: 'horde', weedle: 'horde',
                diglett: 'structure', voltorb: 'structure',
                slowpoke: 'slows-on-hit', slowbro: 'slows-on-hit'
            };
            const defaultMove = { name: 'Tackle', power: 40, type: { name: 'normal' } };

            // --- Utility Functions ---
            function shuffleArray(array) {
                if (!array) return [];
                for (let i = array.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [array[i], array[j]] = [array[j], array[i]]; }
                return array;
            }

            // --- API Fetching & Data Augmentation ---
            async function fetchPokemonData() {
                const pokemonPromises = Array.from({ length: POKEMON_COUNT }, (_, i) => fetch(`https://pokeapi.co/api/v2/pokemon/${i + 1}`).then(res => res.json()));
                const pokemonList = await Promise.all(pokemonPromises);
                const cardDataPromises = pokemonList.map(async (data) => {
                    const trait = pokemonRoles[data.name] || 'melee';
                    const movePromises = shuffleArray([...data.moves]).slice(0, 4).map(m => fetch(m.move.url).then(res => res.json()));
                    const moveDetails = await Promise.all(movePromises);
                    let learnedMoves = moveDetails.filter(m => m.power != null && m.power > 0).slice(0, 2);
                    if (learnedMoves.length === 0) learnedMoves.push(defaultMove);

                    return {
                        id: data.id, name: data.name, image: data.sprites.front_default,
                        hp: data.stats[0].base_stat * 5,
                        speed: data.stats[5].base_stat,
                        cost: Math.max(1, Math.floor((data.stats[0].base_stat * 2) / 20)),
                        types: data.types.map(t => t.type.name),
                        trait: trait,
                        moves: learnedMoves,
                        isFlying: trait === 'flying'
                    };
                });
                pokemonCardPool = await Promise.all(cardDataPromises);
            }

            // --- Draft Phase ---
            function startDraftingPhase() {
                player = { deck: [] };
                let round = 1;
                draftModal.classList.remove('hidden');
                function nextRound() {
                    if (round > DECK_SIZE) {
                        draftModal.classList.add('hidden');
                        const opponentDeck = shuffleArray([...pokemonCardPool]).slice(0, DECK_SIZE);
                        initGame(player.deck, opponentDeck);
                        return;
                    }
                    draftTitle.textContent = `Ronda de Selección ${round}/${DECK_SIZE}`;
                    draftOptions.innerHTML = '';
                    currentDraftChoices = shuffleArray([...pokemonCardPool]).slice(0, 3);
                    currentDraftChoices.forEach(card => {
                        const cardEl = document.createElement('div');
                        cardEl.className = 'card draft-card flex flex-col items-center justify-between p-2 rounded-lg shadow-lg text-center w-28 sm:w-40';
                        cardEl.dataset.name = card.name;
                        cardEl.innerHTML = `
                            <div class="font-bold text-xs sm:text-sm capitalize">${card.name}</div>
                            <img src="${card.image}" alt="${card.name}" class="w-16 h-16 sm:w-24 sm:h-24">
                            <div class="text-[8px] sm:text-xs w-full">
                                <p>Costo: ${card.cost} | HP: ${card.hp}</p>
                                <p class="capitalize">Rasgo: ${card.trait.replace('-', ' ')}</p>
                                <p class="capitalize">Ataque: ${card.moves[0].name}</p>
                            </div>
                        `;
                        cardEl.onclick = () => {
                            player.deck.push(card);
                            round++;
                            nextRound();
                        };
                        draftOptions.appendChild(cardEl);
                    });
                }
                nextRound();
            }

            // --- Game Setup & State ---
            function initGame(playerDeck, opponentDeck) {
                gameContainer.classList.remove('hidden');
                gameContainer.classList.add('flex');
                activeUnits = [];
                activeStructures = [];
                unitsContainer.innerHTML = '';
                unitIdCounter = 0;
                gameTimer = GAME_DURATION_S;
                isSuddenDeath = false;
                gameResult = '';
                timerDisplay.classList.remove('text-red-500');
                player = createParticipant('player', playerDeck);
                opponent = createParticipant('opponent', opponentDeck);
                updateAllTowerHP();
                renderPlayerHand();
                clearIntervals();
                gameLoopInterval = setInterval(gameLoop, GAME_TICK_MS);
                energyInterval = setInterval(regenerateEnergy, 1000);
                aiInterval = setInterval(runAI, 2000);
                timerInterval = setInterval(updateTimer, 1000);
                gameOverModal.classList.add('hidden');
            }

            function createParticipant(type, deck) {
                const participant = {
                    type, energy: STARTING_ENERGY,
                    towers: {
                        'tower-1': { id: `${type}-tower-1`, hp: TOWER_HP, maxHp: TOWER_HP, element: document.getElementById(`${type}-tower-1`), types: ['normal'], isFlying: false },
                        'king-tower': { id: `${type}-king-tower`, hp: KING_TOWER_HP, maxHp: KING_TOWER_HP, element: document.getElementById(`${type}-king-tower`), types: ['normal'], isFlying: false },
                        'tower-2': { id: `${type}-tower-2`, hp: TOWER_HP, maxHp: TOWER_HP, element: document.getElementById(`${type}-tower-2`), types: ['normal'], isFlying: false }
                    },
                    deck: [...deck]
                };
                participant.hand = participant.deck.splice(0, HAND_SIZE);
                return participant;
            }

            // --- Card Drag & Drop Logic (Mouse & Touch) ---
            function renderPlayerHand() {
                playerHandContainer.innerHTML = '';
                player.hand.forEach((card, index) => {
                    if (!card) return;
                    const canAfford = player.energy >= card.cost;
                    const cardEl = document.createElement('div');
                    cardEl.className = `card flex flex-col items-center justify-center p-1 rounded-lg shadow-lg text-center ${!canAfford ? 'disabled' : ''}`;
                    cardEl.innerHTML = `<div class="font-bold text-xs sm:text-sm capitalize">${card.name}</div><img src="${card.image}" alt="${card.name}" class="w-12 h-12 sm:w-16 sm:h-16"><div class="text-[8px] sm:text-xs">Costo: ${card.cost}</div>`;
                    if (canAfford) {
                        cardEl.draggable = true;
                        cardEl.dataset.cardIndex = index;
                        cardEl.addEventListener('dragstart', handleDragStart);
                        cardEl.addEventListener('dragend', handleDragEnd);
                        cardEl.addEventListener('touchstart', handleTouchStart, { passive: false });
                    }
                    playerHandContainer.appendChild(cardEl);
                });
            }

            function handleDragStart(e) {
                if (e.target.classList.contains('disabled')) return;
                draggedCardIndex = parseInt(e.target.closest('.card').dataset.cardIndex);
                e.dataTransfer.effectAllowed = 'move';
                e.target.closest('.card').classList.add('dragging');
                gameBoard.classList.add('dragging-over');
            }
            function handleDragEnd(e) {
                draggedCardIndex = null;
                document.querySelector('.card.dragging')?.classList.remove('dragging');
                gameBoard.classList.remove('dragging-over');
            }
            gameBoard.addEventListener('dragover', (e) => e.preventDefault());
            gameBoard.addEventListener('drop', (e) => {
                e.preventDefault();
                if (draggedCardIndex === null) return;
                const card = player.hand[draggedCardIndex];
                if (!card || player.energy < card.cost) return;
                const boardRect = gameBoard.getBoundingClientRect();
                const x = e.clientX - boardRect.left;
                const y = e.clientY - boardRect.top;
                if (y > boardRect.height * 0.56) playCard(draggedCardIndex, x, y);
                handleDragEnd(e);
            });

            function handleTouchStart(e) {
                e.preventDefault();
                const cardEl = e.target.closest('.card');
                if (!cardEl || cardEl.classList.contains('disabled')) return;

                draggedCardIndex = parseInt(cardEl.dataset.cardIndex);
                cardEl.classList.add('dragging');
                gameBoard.classList.add('dragging-over');

                draggedCardGhost = cardEl.cloneNode(true);
                draggedCardGhost.id = 'dragged-card-ghost';
                draggedCardGhost.style.position = 'absolute';
                draggedCardGhost.style.pointerEvents = 'none';
                draggedCardGhost.style.zIndex = '1000';
                document.body.appendChild(draggedCardGhost);

                const touch = e.touches[0];
                updateGhostPosition(touch.clientX, touch.clientY);
            }

            function handleTouchMove(e) {
                if (draggedCardGhost) {
                    const touch = e.touches[0];
                    updateGhostPosition(touch.clientX, touch.clientY);
                }
            }

            function handleTouchEnd(e) {
                if (draggedCardIndex === null) return;

                const touch = e.changedTouches[0];
                const dropTarget = document.elementFromPoint(touch.clientX, touch.clientY);

                if (gameBoard.contains(dropTarget)) {
                    const card = player.hand[draggedCardIndex];
                    if (card && player.energy >= card.cost) {
                        const boardRect = gameBoard.getBoundingClientRect();
                        const x = touch.clientX - boardRect.left;
                        const y = touch.clientY - boardRect.top;
                        if (y > boardRect.height * 0.56) {
                            playCard(draggedCardIndex, x, y);
                        }
                    }
                }

                document.querySelector('.card.dragging')?.classList.remove('dragging');
                gameBoard.classList.remove('dragging-over');
                if (draggedCardGhost) {
                    draggedCardGhost.remove();
                    draggedCardGhost = null;
                }
                draggedCardIndex = null;
            }

            function updateGhostPosition(x, y) {
                if (draggedCardGhost) {
                    draggedCardGhost.style.left = `${x - draggedCardGhost.offsetWidth / 2}px`;
                    draggedCardGhost.style.top = `${y - draggedCardGhost.offsetHeight / 2}px`;
                }
            }

            document.addEventListener('touchmove', handleTouchMove);
            document.addEventListener('touchend', handleTouchEnd);

            function playCard(cardIndex, x, y) {
                const playedCard = player.hand.splice(cardIndex, 1)[0];
                if (!playedCard) return;
                player.energy -= playedCard.cost;

                const lane = x < gameBoard.clientWidth / 2 ? 'left' : 'right';

                if (playedCard.trait === 'horde') {
                    for (let i = 0; i < 3; i++) {
                        const offsetX = (Math.random() - 0.5) * 60;
                        const offsetY = (Math.random() - 0.5) * 60;
                        let hordeUnit = { ...playedCard, lane, hp: Math.round(playedCard.hp / 3), moves: [{...playedCard.moves[0], power: Math.round(playedCard.moves[0].power / 2)}] };
                        spawnUnit('player', hordeUnit, x + offsetX, y + offsetY);
                    }
                } else if (playedCard.trait === 'structure') {
                    spawnStructure('player', playedCard, x, y);
                } else {
                    spawnUnit('player', {...playedCard, lane}, x, y);
                }

                player.deck.push(playedCard);
                const nextCard = player.deck.shift();
                if (nextCard) player.hand.push(nextCard);
                renderPlayerHand();
                updateEnergyBars();
            }

            // --- Game Loop & Core Logic ---
            function spawnUnit(owner, card, x, y) {
                unitIdCounter++;
                const unit = { id: unitIdCounter, owner, ...card, maxHp: card.hp, x, y, target: null, attackCooldown: 0, statusEffects: [], baseSpeed: card.speed };
                const unitEl = document.createElement('div');
                unitEl.id = `unit-${unit.id}`;
                unitEl.className = `pokemon-unit absolute flex flex-col items-center pointer-events-none ${unit.isFlying ? 'flying' : ''}`;
                unitEl.style.left = `${x - 32}px`;
                unitEl.style.top = `${y - 32}px`;
                unitEl.innerHTML = `<img src="${card.image}" class="w-12 h-12 sm:w-16 sm:h-16" style="transform: ${owner === 'opponent' ? 'scaleX(-1)' : ''};"><div class="hp-bar w-10 sm:w-12 h-1.5"><div class="hp-bar-inner" style="width: 100%;"></div></div>`;
                unitsContainer.appendChild(unitEl);
                unit.element = unitEl;
                activeUnits.push(unit);
            }
            function spawnStructure(owner, card, x, y) {
                unitIdCounter++;
                const structure = {
                    id: unitIdCounter, owner, ...card, maxHp: card.hp, x, y,
                    spawnCooldown: 0, spawnRate: 5000
                };
                const structureEl = document.createElement('div');
                structureEl.id = `unit-${structure.id}`;
                structureEl.className = 'structure absolute flex flex-col items-center justify-center';
                structureEl.style.left = `${x - 30}px`;
                structureEl.style.top = `${y - 15}px`;
                structureEl.innerHTML = `<div class="hp-bar w-full h-1.5"><div class="hp-bar-inner" style="width: 100%;"></div></div>`;
                unitsContainer.appendChild(structureEl);
                structure.element = structureEl;
                activeStructures.push(structure);
            }
            function regenerateEnergy() {
                if (player.energy < MAX_ENERGY) player.energy++;
                if (opponent.energy < MAX_ENERGY) opponent.energy++;
                updateEnergyBars();
                renderPlayerHand();
            }
            function gameLoop() {
                processStatusEffects();
                moveUnits();
                findTargets();
                processAttacks();
                processStructures();
                cleanupUnits();
                checkGameOver();
            }
            function moveUnits() {
                const boardHeight = gameBoard.clientHeight;
                const riverMidY = boardHeight * 0.5;
                const bridge1X = gameBoard.clientWidth * 0.25;
                const bridge2X = gameBoard.clientWidth * 0.75;

                activeUnits.forEach(unit => {
                    if (unit.target) return;
                    const speed = (unit.speed / 100) * 4;
                    const direction = unit.owner === 'player' ? -1 : 1;

                    if (!unit.isFlying && ((unit.owner === 'player' && unit.y > riverMidY) || (unit.owner === 'opponent' && unit.y < riverMidY))) {
                        const targetX = unit.lane === 'left' ? bridge1X : bridge2X;
                        const angle = Math.atan2(riverMidY - unit.y, targetX - unit.x);
                        unit.x += Math.cos(angle) * speed;
                        unit.y += Math.sin(angle) * speed;
                    } else {
                        unit.y += direction * speed;
                    }
                    unit.element.style.left = `${unit.x - 32}px`;
                    unit.element.style.top = `${unit.y - 32}px`;
                });
            }
            function findTargets() {
                activeUnits.forEach(unit => {
                    const enemyType = unit.owner === 'player' ? 'opponent' : 'player';
                    const enemies = (enemyType === 'player') ? player : opponent;
                    const enemyUnits = activeUnits.filter(u => u.owner === enemyType);
                    const enemyTowers = Object.values(enemies.towers).filter(t => t.hp > 0);

                    let laneTower = null;
                    if (unit.lane === 'left') {
                        laneTower = enemies.towers['tower-1'].hp > 0 ? enemies.towers['tower-1'] : enemies.towers['king-tower'];
                    } else { // unit.lane is 'right'
                        laneTower = enemies.towers['tower-2'].hp > 0 ? enemies.towers['tower-2'] : enemies.towers['king-tower'];
                    }

                    let potentialTargets = (unit.trait === 'building-focused') ? [laneTower, ...enemyTowers.filter(t => t.id.includes('tower'))] : [...enemyUnits, ...enemyTowers];
                    if (!unit.isFlying) {
                        potentialTargets = potentialTargets.filter(t => !t.isFlying);
                    }

                    let closestTarget = null;
                    let minDistance = Infinity;

                    if (unit.trait === 'building-focused') {
                        closestTarget = laneTower;
                        minDistance = getDistance(unit, closestTarget);
                    } else {
                        potentialTargets.forEach(target => {
                            const dist = getDistance(unit, target);
                            if (dist < minDistance) {
                                minDistance = dist;
                                closestTarget = target;
                            }
                        });
                    }

                    const attackRange = (unit.trait === 'ranged' || unit.trait === 'slows-on-hit') ? 200 : 80;
                    if (minDistance < attackRange) unit.target = closestTarget;
                    else unit.target = null;
                });
            }
            function calculateDamage(attacker, defender) {
                const move = attacker.moves[Math.floor(Math.random() * attacker.moves.length)];
                let multiplier = 1;
                let effectiveness = '';
                const attackType = move.type.name;

                defender.types.forEach(defenseType => {
                    const typeInfo = typeChart[attackType];
                    if (typeInfo?.strong?.includes(defenseType)) {
                        multiplier *= 1.5;
                        effectiveness = '¡Súper efectivo!';
                    }
                    if (typeInfo?.weak?.includes(defenseType)) {
                        multiplier *= 0.5;
                        effectiveness = 'No es muy efectivo...';
                    }
                    if (typeInfo?.immune?.includes(defenseType)) {
                        multiplier = 0;
                        effectiveness = '¡Inmune!';
                    }
                });
                return { damage: Math.round((move.power || 20) * multiplier * 0.5), effectiveness };
            }
            function processAttacks() {
                activeUnits.forEach(unit => {
                    const speedMultiplier = unit.statusEffects.some(e => e.type === 'slow') ? 0.5 : 1;
                    if (unit.attackCooldown > 0) {
                        unit.attackCooldown -= (GAME_TICK_MS * speedMultiplier);
                        return;
                    }
                    if (unit.target) {
                        unit.attackCooldown = 1500;
                        if (unit.trait === 'ranged' || unit.trait === 'slows-on-hit') {
                            createProjectile(unit, unit.target);
                        } else if (unit.trait === 'splash') {
                            createSplashAnimation(unit.target, 60);
                            const enemiesInSplash = findUnitsInRadius(unit.target, 60, unit.owner === 'player' ? 'opponent' : 'player');
                            enemiesInSplash.forEach(enemy => dealDamage(unit, enemy));
                        } else {
                            dealDamage(unit, unit.target);
                        }
                    }
                });
            }
            function processStructures() {
                activeStructures.forEach(structure => {
                    structure.spawnCooldown -= GAME_TICK_MS;
                    if (structure.spawnCooldown <= 0) {
                        structure.spawnCooldown = structure.spawnRate;
                        const spawnedUnitCard = pokemonCardPool.find(p => p.name === structure.name);
                        if (spawnedUnitCard) {
                             const lane = structure.x < gameBoard.clientWidth / 2 ? 'left' : 'right';
                             spawnUnit(structure.owner, {...spawnedUnitCard, lane, hp: Math.round(spawnedUnitCard.hp / 2)}, structure.x, structure.y);
                        }
                    }
                });
            }
            function processStatusEffects() {
                activeUnits.forEach(unit => {
                    let isSlowed = false;
                    unit.statusEffects = unit.statusEffects.filter(effect => {
                        effect.duration -= GAME_TICK_MS;
                        if (effect.duration > 0) {
                            if (effect.type === 'slow') isSlowed = true;
                            return true;
                        }
                        return false;
                    });
                    unit.speed = unit.baseSpeed * (isSlowed ? 0.5 : 1);
                    if (isSlowed) unit.element.classList.add('slowed');
                    else unit.element.classList.remove('slowed');
                });
            }
            function dealDamage(attacker, defender) {
                const { damage, effectiveness } = calculateDamage(attacker, defender);
                defender.hp -= damage;
                if (effectiveness) showDamageIndicator(defender, effectiveness);

                if (attacker.trait === 'slows-on-hit' && defender.statusEffects && !defender.statusEffects.some(e => e.type === 'slow')) {
                    defender.statusEffects.push({ type: 'slow', duration: 2000 });
                }

                if (defender.element.classList.contains('pokemon-unit') || defender.element.classList.contains('structure')) {
                    const hpBar = defender.element.querySelector('.hp-bar-inner');
                    if(hpBar) hpBar.style.width = `${Math.max(0, (defender.hp / defender.maxHp) * 100)}%`;
                } else {
                    updateTowerHP(defender);
                }
            }
            function cleanupUnits() {
                activeUnits = activeUnits.filter(unit => {
                    if (unit.hp <= 0) {
                        unit.element.remove();
                        return false;
                    }
                    return true;
                });
                activeStructures = activeStructures.filter(structure => {
                    if (structure.hp <= 0) {
                        structure.element.remove();
                        return false;
                    }
                    return true;
                });
            }
            function checkGameOver() {
                if (player.towers['king-tower'].hp <= 0) {
                    endGame('¡Has Perdido!');
                } else if (opponent.towers['king-tower'].hp <= 0) {
                    endGame('¡Has Ganado!');
                } else if (isSuddenDeath) {
                    if (Object.values(player.towers).some(t => t.hp <= 0 && t.id.includes('tower'))) endGame('¡Has Perdido!');
                    else if (Object.values(opponent.towers).some(t => t.hp <= 0 && t.id.includes('tower'))) endGame('¡Has Ganado!');
                }
            }
            function endGame(message) {
                clearIntervals();
                gameResult = message;
                gameOverText.textContent = message;
                gameOverModal.classList.remove('hidden');
            }
            function clearIntervals() {
                clearInterval(gameLoopInterval);
                clearInterval(energyInterval);
                clearInterval(aiInterval);
                clearInterval(timerInterval);
            }
            function updateTimer() {
                gameTimer--;
                const minutes = Math.floor(gameTimer / 60);
                const seconds = gameTimer % 60;
                timerDisplay.textContent = `${minutes}:${seconds.toString().padStart(2, '0')}`;

                if (gameTimer <= 0) {
                    if (isSuddenDeath) {
                        endGame('¡Empate!');
                    } else {
                        const playerScore = Object.values(opponent.towers).filter(t => t.hp <= 0).length;
                        const opponentScore = Object.values(player.towers).filter(t => t.hp <= 0).length;

                        if (playerScore > opponentScore) {
                            endGame('¡Has Ganado!');
                        } else if (opponentScore > playerScore) {
                            endGame('¡Has Perdido!');
                        } else {
                            isSuddenDeath = true;
                            gameTimer = SUDDEN_DEATH_S;
                            timerDisplay.textContent = `Muerte Súbita`;
                            timerDisplay.classList.add('text-red-500');
                        }
                    }
                }
            }
            function runAI() {
                const playerUnitsOnOurSide = activeUnits.filter(u => u.owner === 'player' && u.y < gameBoard.clientHeight * 0.5);

                if (playerUnitsOnOurSide.length > 0 && opponent.energy >= 3) {
                    const cardToPlay = opponent.hand.find(c => c.trait === 'splash' || c.trait === 'ranged') || opponent.hand.find(c => c.cost <= opponent.energy);
                    if (cardToPlay) {
                        const cardIndex = opponent.hand.indexOf(cardToPlay);
                        playAICard(cardIndex, gameBoard.clientWidth / 2, gameBoard.clientHeight * 0.3);
                        return;
                    }
                }

                if (Math.random() < 0.25 && opponent.energy < 8) return;
                const affordableCards = opponent.hand.filter(card => card && opponent.energy >= card.cost);
                if (affordableCards.length === 0) return;
                let cardToPlay;
                if (opponent.energy >= 7) {
                    affordableCards.sort((a, b) => b.cost - a.cost);
                    cardToPlay = affordableCards[0];
                } else {
                    cardToPlay = affordableCards[Math.floor(Math.random() * affordableCards.length)];
                }
                const cardIndex = opponent.hand.indexOf(cardToPlay);
                if (cardIndex !== -1) {
                    const x = Math.random() * (gameBoard.clientWidth - 80) + 40;
                    const y = gameBoard.clientHeight * (0.2 + Math.random() * 0.2);
                    playAICard(cardIndex, x, y);
                }
            }
            function playAICard(cardIndex, x, y) {
                const playedCard = opponent.hand.splice(cardIndex, 1)[0];
                opponent.energy -= playedCard.cost;
                const lane = x < gameBoard.clientWidth / 2 ? 'left' : 'right';

                if (playedCard.trait === 'horde') {
                    for (let i = 0; i < 3; i++) {
                        const offsetX = (Math.random() - 0.5) * 60;
                        const offsetY = (Math.random() - 0.5) * 60;
                        let hordeUnit = { ...playedCard, lane, hp: Math.round(playedCard.hp / 3), moves: [{...playedCard.moves[0], power: Math.round(playedCard.moves[0].power / 2)}] };
                        spawnUnit('opponent', hordeUnit, x + offsetX, y + offsetY);
                    }
                } else if (playedCard.trait === 'structure') {
                    spawnStructure('opponent', playedCard, x, y);
                } else {
                    spawnUnit('opponent', {...playedCard, lane}, x, y);
                }

                opponent.deck.push(playedCard);
                const nextCard = opponent.deck.shift();
                if (nextCard) opponent.hand.push(nextCard);

                updateEnergyBars();
            }

            async function callGemini(prompt, schema) {
                console.log("Mock Gemini call with prompt:", prompt);

                // Simulate API call delay
                await new Promise(res => setTimeout(res, 500));

                if (prompt.includes("Recomiéndame uno de los tres Pokémon")) {
                    const recommended = currentDraftChoices[Math.floor(Math.random() * currentDraftChoices.length)];
                    return {
                        recommendation: recommended.name,
                        reason: `¡${recommended.name} es una excelente elección! Su rasgo '${recommended.trait}' y su bajo costo de energía complementan bien cualquier mazo inicial.`,
                    };
                }

                if (prompt.includes("Soy un analista de batallas Pokémon")) {
                     const opponentThreat = opponent.deck.sort((a, b) => b.cost - a.cost)[0];
                     const playerCounter = player.deck.find(p => p.types.some(type => typeChart[type]?.strong?.some(st => opponentThreat.types.includes(st)))) || player.deck[0];
                    return {
                        threat: opponentThreat.name,
                        counter: playerCounter.name,
                        reason: `${opponentThreat.name} es la mayor amenaza debido a su alto HP. Usa a ${playerCounter.name} para contrarrestarlo eficazmente.`
                    };
                }

                if (prompt.includes("Acabo de jugar una partida de PokéClash")) {
                    if (gameResult.includes("Ganado")) {
                        return { tip: "¡Gran victoria! Tu estrategia fue sólida. Para la próxima, intenta presionar el carril opuesto después de una defensa exitosa." };
                    } else {
                        return { tip: "¡Casi lo logras! Considera incluir una carta de menor costo en tu mazo para ciclar más rápido y tener más opciones defensivas." };
                    }
                }

                // Fallback for any other unexpected prompt
                return {
                    recommendation: "Pikachu",
                    reason: "Pikachu es una opción versátil y confiable.",
                    threat: "Charizard",
                    counter: "Golem",
                    tip: "¡Sigue así!"
                };
            }

            async function getGeminiDraftTip() {
                geminiTipButton.disabled = true;
                geminiTipButton.textContent = "Pensando...";

                const currentDeckStr = player.deck.length > 0 ? player.deck.map(p => p.name).join(', ') : "Ninguno";
                const choicesStr = currentDraftChoices.map(p => `- ${p.name} (Rasgo: ${p.trait}, Costo: ${p.cost}, Tipos: ${p.types.join('/')})`).join('\n');

                const prompt = `Eres un estratega experto de Pokémon. Estoy construyendo mi mazo de 8 cartas. Mi mazo actual es: ${currentDeckStr}. Ahora debo elegir una de estas tres opciones:\n${choicesStr}\n\nRecomiéndame uno de los tres Pokémon y dame una razón breve y estratégica de por qué encaja mejor con mi mazo actual. Considera el costo de energía, el rasgo de la carta y la sinergia de tipos.`;
                const schema = { type: "OBJECT", properties: { "recommendation": { "type": "STRING" }, "reason": { "type": "STRING" } }, required: ["recommendation", "reason"] };

                try {
                    const result = await callGemini(prompt, schema);
                    tipTitle.textContent = `Recomendación: ${result.recommendation}`;
                    tipReason.textContent = result.reason;
                    tipModal.classList.remove('hidden');
                    document.querySelectorAll('.draft-card').forEach(cardEl => {
                        cardEl.classList.remove('recommended');
                        if (cardEl.dataset.name.toLowerCase() === result.recommendation.toLowerCase()) {
                            cardEl.classList.add('recommended');
                        }
                    });
                } catch (error) {
                    console.error("Error getting Gemini tip:", error);
                    tipTitle.textContent = "Error";
                    tipReason.textContent = "No se pudo obtener el consejo. Por favor, inténtalo de nuevo.";
                    tipModal.classList.remove('hidden');
                } finally {
                    geminiTipButton.disabled = false;
                    geminiTipButton.innerHTML = "✨ Consejo del Entrenador";
                }
            }

            async function getGeminiRivalAnalysis() {
                geminiAnalysisButton.disabled = true;
                const playerDeckStr = player.deck.map(p => `${p.name} (Rasgo: ${p.trait})`).join(', ');
                const opponentDeckStr = opponent.deck.map(p => `${p.name} (Rasgo: ${p.trait})`).join(', ');

                const prompt = `Soy un analista de batallas Pokémon. Mi mazo es: [${playerDeckStr}]. El mazo de mi rival es: [${opponentDeckStr}]. ¿Cuál es la mayor amenaza en el mazo del rival y cuál es mi mejor carta para contrarrestarla? Sé breve y directo.`;
                const schema = { type: "OBJECT", properties: { "threat": { "type": "STRING" }, "counter": { "type": "STRING" }, "reason": { "type": "STRING" } }, required: ["threat", "counter", "reason"] };

                try {
                    const result = await callGemini(prompt, schema);
                    tipTitle.textContent = `Análisis del Rival`;
                    tipReason.innerHTML = `<p class="mb-2"><strong class="text-red-400">Mayor Amenaza:</strong> ${result.threat}</p><p class="mb-2"><strong class="text-green-400">Mejor Counter:</strong> ${result.counter}</p><p>${result.reason}</p>`;
                    tipModal.classList.remove('hidden');
                } catch (error) {
                    console.error("Error getting Gemini analysis:", error);
                } finally {
                    geminiAnalysisButton.disabled = false;
                }
            }

            async function getGeminiPostGameTip() {
                geminiPostGameButton.disabled = true;
                const playerDeckStr = player.deck.map(p => p.name).join(', ');
                const opponentDeckStr = opponent.deck.map(p => p.name).join(', ');

                const prompt = `Acabo de jugar una partida de PokéClash. Yo ${gameResult}. Mi mazo era [${playerDeckStr}] y el de mi rival era [${opponentDeckStr}]. Basado en los mazos, dame un consejo estratégico breve para mejorar en la próxima partida.`;
                const schema = { type: "OBJECT", properties: { "tip": { "type": "STRING" } }, required: ["tip"] };

                try {
                    const result = await callGemini(prompt, schema);
                    tipTitle.textContent = `Consejo Post-partida`;
                    tipReason.textContent = result.tip;
                    tipModal.classList.remove('hidden');
                } catch (error) {
                    console.error("Error getting Gemini post-game tip:", error);
                } finally {
                    geminiPostGameButton.disabled = false;
                }
            }

            function getDistance(unit, target) {
                const targetPos = getElementCenter(target.element);
                return Math.sqrt(Math.pow(unit.x - targetPos.x, 2) + Math.pow(unit.y - targetPos.y, 2));
            }
            function getElementCenter(element) {
                const rect = element.getBoundingClientRect();
                const boardRect = gameBoard.getBoundingClientRect();
                return {
                    x: rect.left - boardRect.left + rect.width / 2,
                    y: rect.top - boardRect.top + rect.height / 2
                };
            }
            function findUnitsInRadius(centerTarget, radius, enemyType) {
                const centerPos = getElementCenter(centerTarget.element);
                return activeUnits.filter(unit => {
                    if (unit.owner !== enemyType) return false;
                    const unitPos = getElementCenter(unit.element);
                    const distance = Math.sqrt(Math.pow(centerPos.x - unitPos.x, 2) + Math.pow(centerPos.y - unitPos.y, 2));
                    return distance <= radius;
                });
            }
            function createProjectile(attacker, target) {
                const projectile = document.createElement('div');
                projectile.className = 'projectile';
                const startPos = getElementCenter(attacker.element);
                projectile.style.left = `${startPos.x}px`;
                projectile.style.top = `${startPos.y}px`;
                unitsContainer.appendChild(projectile);

                const targetPos = getElementCenter(target.element);
                setTimeout(() => {
                    projectile.style.transform = `translate(${targetPos.x - startPos.x}px, ${targetPos.y - startPos.y}px)`;
                }, 20);

                setTimeout(() => {
                    projectile.remove();
                    dealDamage(attacker, target);
                }, 220);
            }
            function createSplashAnimation(target, radius) {
                const splash = document.createElement('div');
                splash.className = 'splash-animation';
                const center = getElementCenter(target.element);
                splash.style.width = `${radius * 2}px`;
                splash.style.height = `${radius * 2}px`;
                splash.style.left = `${center.x - radius}px`;
                splash.style.top = `${center.y - radius}px`;
                unitsContainer.appendChild(splash);
                setTimeout(() => splash.remove(), 300);
            }
            function showDamageIndicator(target, text) {
                const indicator = document.createElement('div');
                indicator.textContent = text;
                indicator.className = 'damage-indicator';
                if (text.includes('Súper')) indicator.classList.add('super-effective');
                if (text.includes('No es')) indicator.classList.add('not-effective');

                const center = getElementCenter(target.element);
                indicator.style.left = `${center.x - 30}px`;
                indicator.style.top = `${center.y - 20}px`;
                unitsContainer.appendChild(indicator);
                setTimeout(() => indicator.remove(), 1000);
            }
            function updateEnergyBars() {
                playerEnergyBar.style.width = `${(player.energy / MAX_ENERGY) * 100}%`;
                opponentEnergyBar.style.width = `${(opponent.energy / MAX_ENERGY) * 100}%`;
            }
            function updateTowerHP(tower) {
                const hpBar = tower.element.querySelector('.hp-bar-inner');
                if (hpBar) {
                    hpBar.style.width = `${Math.max(0, (tower.hp / tower.maxHp) * 100)}%`;
                }
            }
            function updateAllTowerHP() {
                Object.values(player.towers).forEach(t => updateTowerHP(t));
                Object.values(opponent.towers).forEach(t => updateTowerHP(t));
            }
            async function main() {
                await fetchPokemonData();
                if (pokemonCardPool.length > 0) {
                    loadingModal.classList.add('hidden');
                    startDraftingPhase();
                }
            }
            restartButton.addEventListener('click', () => {
                gameOverModal.classList.add('hidden');
                gameContainer.classList.add('hidden');
                gameContainer.classList.remove('flex');
                startDraftingPhase();
            });
            geminiTipButton.addEventListener('click', getGeminiDraftTip);
            geminiAnalysisButton.addEventListener('click', getGeminiRivalAnalysis);
            geminiPostGameButton.addEventListener('click', getGeminiPostGameTip);
            closeTipButton.addEventListener('click', () => tipModal.classList.add('hidden'));
            main();
        });
