export const ranks = [
  ['Novice', 'Start with a few taps and your favorite paint.'],
  ['Apprentice', 'Read the plan, mark your cuts and make parts fit.'],
  ['Carpenter', 'Line up joins and give your frames support.'],
  ['Expert', 'Work out lengths and plan cuts that save wood.'],
  ['Master', 'Combine angles, careful cuts and strong frames.'],
];
export const chapter = (id) => Math.floor((id - 1) / 10);
export const stepNames = {
  nail: 'Hammer',
  fit: 'Assemble',
  sand: 'Sand',
  measure: 'Measure',
  angle: 'Angle',
  drill: 'Drill',
  joint: 'Join',
  brace: 'Brace',
  plan: 'Plan cuts',
  paint: 'Paint',
};

// A plan is a chain of small jobs. Lengths are in cm, angles in degrees.
// No time or score gates. All the plans can be opened from the map.
const nail = { type: 'nail' };
const fit = (...names) => ({ type: 'fit', names });
const sand = (rows = 2) => ({ type: 'sand', rows });
const measure = (length, part, start = 0, question = '', reason = '') => ({
  type: 'measure',
  length,
  part,
  start,
  question,
  reason,
  max: [10, 12, 16, 20, 24, 30, 36].find((n) => n >= start + length + 2),
});
const angle = (degrees, question = '', reason = '') => ({
  type: 'angle',
  degrees,
  question,
  reason,
});
const drill = (cols, rows, holes, mirror = false) => ({
  type: 'drill',
  cols,
  rows,
  holes: holes.split(' '),
  mirror,
});
const joint = (pos, width, size = 8) => ({ type: 'joint', pos, width, size });
const brace = (bays, direction = '') => ({ type: 'brace', bays, direction });
const plan = (stock, cuts, kerf = 0) => ({ type: 'plan', stock, cuts, kerf });
const paint = { type: 'paint' };
const levels = [];
function build(name, story, lesson, color, ...steps) {
  const id = levels.length + 1;
  levels.push({ id, name, story, lesson, color, steps: [...steps, paint] });
}

build(
  'Birdhouse',
  'Sky needs a cozy home.',
  'A roof sticks out past the walls to keep rain away from the door.',
  0,
  nail,
);
build(
  'Toy car',
  'Fern wants to race!',
  'Wheels on the same axle need to be the same size for a smooth ride.',
  1,
  fit('Rear wheels', 'Front wheels'),
);
build(
  'Trail sign',
  'Point the way to the workshop.',
  'Two nails keep a sign from spinning around a single nail.',
  2,
  fit('Arrow'),
  nail,
);
build(
  'Pencil cup',
  'Give Chip’s pencils a home.',
  'The long lines in wood are called grain. Sand along them to smooth rough spots.',
  3,
  sand(1),
  fit('Red pencil', 'Yellow pencil'),
);
build(
  'Sailboat',
  'Sky wants to catch the wind.',
  'The upright pole that holds a sail is called a mast.',
  1,
  measure(5, 'mast'),
  fit('Sail', 'Flag'),
);
build(
  'Little stool',
  'Clover needs a seat.',
  'The bar between the legs helps keep them from spreading apart.',
  6,
  measure(6, 'top'),
  fit('Top'),
  nail,
);
build(
  'Flower box',
  'Plant a row of flowers.',
  'A hole in the bottom lets extra water drain out of a planter.',
  4,
  drill(4, 2, 'B1 B4'),
  fit('Rim', 'Tall flower'),
  nail,
);
build(
  'Picture frame',
  'Frame a view of the hills.',
  'A frame has two pairs of matching sides. The corners should be square.',
  7,
  measure(8, 'rail'),
  sand(2),
  fit('Base', 'Top rail'),
  nail,
);
build(
  'Toy train',
  'Get the first engine rolling.',
  'The cab shelters the driver. The chimney carries smoke up and away.',
  0,
  measure(7, 'base'),
  drill(5, 2, 'B1 B3 B5'),
  fit('Cab', 'Chimney', 'Front wheels'),
);
build(
  'Puppy hut',
  'Build a den for a sleepy pup.',
  'Sloping roof panels help rain roll down and away from the walls.',
  3,
  measure(9, 'roof board'),
  sand(2),
  fit('Door', 'Roof', 'Bone'),
  nail,
);

build(
  'Toolbox',
  'Carry tools across the meadow.',
  'A centered handle keeps a toolbox balanced when both sides weigh the same.',
  0,
  measure(9, 'handle', 2),
  drill(5, 3, 'B1 B5'),
  fit('Left cheek', 'Right cheek', 'Handle'),
  nail,
);
build(
  'Airplane',
  'Give Sky a flying friend.',
  'A centered wing reaches equally far on either side of a plane.',
  2,
  measure(12, 'wing'),
  angle(20),
  sand(2),
  fit('Tail', 'Wings', 'Propeller'),
);
build(
  'Serving tray',
  'Bring snacks to the crew.',
  'The raised rim catches things that slide when you carry the tray.',
  1,
  measure(10, 'rim', 3),
  drill(5, 3, 'A2 A4 C2 C4'),
  sand(2),
  fit('Boards', 'Rim', 'Right grip'),
  nail,
);
build(
  'Park bench',
  'Make a spot for two friends.',
  'A rail low between the legs keeps the seat steady.',
  3,
  measure(13, 'seat'),
  angle(15),
  fit('Lower rail', 'Seat', 'Backrest'),
  nail,
);
build(
  'Coat rack',
  'Hang up the forest coats.',
  'Brackets under a shelf carry its weight back to the wall.',
  7,
  drill(7, 2, 'B1 B3 B5 B7'),
  measure(11, 'shelf', 3),
  joint(2, 3),
  fit('Brackets', 'Shelf', 'Hooks'),
  nail,
);
build(
  'Tall ship',
  'Set sail for the island.',
  'Two masts let this little ship carry more sails without making it taller.',
  0,
  measure(8, 'mast', 4),
  angle(35),
  joint(4, 2),
  fit('Deck', 'Rear sail', 'Front sail', 'Pennant'),
);
build(
  'Nightstand',
  'Save a spot for bedtime books.',
  'A drawer needs a small gap on each side so it can slide.',
  6,
  measure(10, 'drawer', 0, 'A 12 cm gap needs 1 cm free on each side.', '12 − 1 − 1 = 10 cm.'),
  joint(1, 4),
  sand(2),
  fit('Sides', 'Drawer', 'Top', 'Books'),
  nail,
);
build(
  'Garden gate',
  'Keep carrots safe from visitors.',
  'A wooden brace from the lower hinge up to the latch helps stop a gate from sagging.',
  1,
  measure(13, 'rail', 2),
  angle(45),
  brace(1, 'up'),
  fit('High rail', 'Pickets', 'Brace'),
  nail,
);
build(
  'Pull wagon',
  'Take the parcels to town.',
  'The axle runs between two wheels. The wheels turn around it.',
  0,
  measure(7, 'axle', 2, 'Cut half of a 14 cm stick.', '14 ÷ 2 = 7 cm.'),
  drill(6, 3, 'A1 A6 C1 C6'),
  joint(3, 3),
  fit('Wheels', 'Handle', 'Parcels'),
  nail,
);
build(
  'Picnic table',
  'Set the table under the trees.',
  'The long cross rails under this tabletop also support both benches.',
  3,
  measure(14, 'seat', 3),
  angle(25),
  joint(2, 4),
  brace(2),
  fit('A frames', 'Cross rails', 'Benches', 'Tabletop'),
);

build(
  'Bookcase',
  'Build a tiny forest library.',
  'The back panel helps stop a bookcase from leaning sideways.',
  1,
  measure(
    12,
    'shelf',
    2,
    'The case is 16 cm wide. Both sides are 2 cm thick.',
    '16 − 2 − 2 = 12 cm.',
  ),
  joint(5, 3, 10),
  drill(5, 4, 'A1 A5 C1 C5'),
  fit('Sides', 'Shelves', 'Crown'),
  nail,
);
build(
  'Doll bed',
  'A little bed for a little bear.',
  'Gaps between bed slats let air flow under the mattress.',
  4,
  plan([10, 10], [6, 3, 4, 7]),
  measure(8, 'slat', 5),
  sand(3),
  joint(2, 5, 10),
  fit('Rails', 'Slats', 'Headboard', 'Bedding'),
  nail,
);
build(
  'Mantel clock',
  'Help Chip keep time.',
  'The short hand moves one hour mark for every full turn of the long hand.',
  1,
  angle(30, 'Split a full turn into 12 equal hours.', '360° ÷ 12 = 30°.'),
  drill(5, 5, 'C3 A3 C5 E3 C1'),
  measure(6, 'hand', 2, 'One hand is 9 cm. Cut the other 3 cm shorter.', '9 − 3 = 6 cm.'),
  fit('Feet', 'Face', 'Short hand', 'Long hand'),
);
build(
  'Footbridge',
  'Cross the brook together.',
  'A diagonal turns a rectangle into triangles that keep their shape under a sideways push.',
  0,
  plan([12, 12], [4, 7, 5, 8]),
  joint(3, 4, 10),
  angle(40),
  brace(2, 'up'),
  fit('Supports', 'Deck', 'Rails', 'Cross braces'),
  nail,
);
build(
  'Wheelbarrow',
  'Move soil to the garden.',
  'Put a heavy load close to the wheel and your hands have less weight to lift.',
  6,
  measure(15, 'handle', 1, 'Add a 4 cm grip to an 11 cm shaft.', '11 + 4 = 15 cm.'),
  angle(15),
  drill(6, 4, 'A2 A5 D2 D5'),
  joint(5, 2, 10),
  fit('Handles', 'Legs', 'Tub', 'Wheel'),
  nail,
);
build(
  'Fruit stall',
  'Open a shop in the square.',
  'An awning is a small roof that gives shade and keeps rain off the fruit.',
  0,
  plan([13, 12], [8, 7, 4, 6]),
  measure(16, 'counter', 3),
  angle(20),
  brace(2, 'down'),
  fit('Base', 'Counter', 'Folded awning', 'Baskets'),
  nail,
);
build(
  'Marble run',
  'Send a marble down the ramps.',
  'A higher end gives the marble a slope to roll down. Each gap leads to the next ramp.',
  3,
  measure(9, 'ramp', 5, 'Cut three equal ramps from 27 cm.', '27 ÷ 3 = 9 cm.'),
  angle(15, 'Use half of a 30° slope.', '30° ÷ 2 = 15°.'),
  drill(6, 4, 'A1 B6 C1 D6'),
  sand(3),
  fit('Ramps', 'Catch box', 'Ball'),
  nail,
);
build(
  'Red barn',
  'Make a home for the hay.',
  'Crossed boards help the wide door stay square as it swings.',
  0,
  plan([14, 14], [5, 8, 6, 9]),
  joint(3, 5, 10),
  angle(45, 'Use half a right angle.', '90° ÷ 2 = 45°.'),
  brace(3),
  fit('Posts', 'Walls', 'Door', 'Roof'),
  nail,
);
build(
  'Treasure chest',
  'Keep the town’s treasures safe.',
  'Metal bands wrap around the boards to hold them tightly together.',
  5,
  measure(18, 'lid', 2, 'The box is 16 cm. Add 1 cm at each end.', '16 + 1 + 1 = 18 cm.'),
  plan([15, 12], [8, 6, 7, 6]),
  drill(7, 4, 'A1 A7 D1 D7 B4'),
  joint(6, 3, 10),
  sand(3),
  fit('Cabinet', 'Lid', 'Bands', 'Latch', 'Grips'),
);
build(
  'Lighthouse',
  'Show the boats the way home.',
  'Wider rings at the bottom give a tall tower a broad base.',
  0,
  plan([16, 14], [9, 6, 7, 8]),
  measure(12, 'base', 5, 'The top is 8 cm. Make the base half as wide again.', '8 + 4 = 12 cm.'),
  angle(60, 'Divide a full turn into six equal parts.', '360° ÷ 6 = 60°.'),
  joint(2, 6, 10),
  drill(5, 5, 'A3 B2 B4 D2 D4'),
  fit('Base', 'Tower', 'Beacon', 'Cap'),
);

build(
  'Workbench',
  'Make Chip a sturdier bench.',
  'A vise holds a board still so that a mark or cut stays in place.',
  1,
  plan([15, 15], [8, 4, 7, 3, 8]),
  measure(13.5, 'rail', 2, 'Cut half of 27 cm.', '27 ÷ 2 = 13.5 cm.'),
  joint(5, 4, 12),
  drill(6, 4, 'A1 C2 D3', true),
  brace(3, 'down'),
  fit('Legs', 'Rails', 'Top', 'Vise', 'Hammer'),
  nail,
);
build(
  'Chest of drawers',
  'Sort all those tiny treasures.',
  'Equal spaces between the runners keep every drawer sliding at the same height.',
  3,
  measure(11.5, 'runner', 3, 'Two runners share 23 cm equally.', '23 ÷ 2 = 11.5 cm.'),
  plan([18, 16], [10, 4, 7, 6, 7]),
  joint(3, 5, 12),
  drill(7, 4, 'A1 B3 D2', true),
  sand(3),
  fit('Case', 'Bottom drawer', 'Middle drawer', 'Top drawer', 'Top'),
);
build(
  'Swing set',
  'Build two swings by the pond.',
  'The wide feet of the A frames make a stable base for the swings.',
  4,
  plan([15, 13], [9, 4, 6, 4, 5]),
  angle(25, 'The legs spread 50° apart. Find one side.', '50° ÷ 2 = 25°.'),
  joint(6, 4, 12),
  measure(14, 'bar', 5, 'Two 6 cm seats need a 2 cm gap.', '6 + 6 + 2 = 14 cm.'),
  brace(3, 'up'),
  fit('Posts', 'Braces', 'Crossbar', 'Left swing', 'Right swing'),
  nail,
);
build(
  'Truck crane',
  'Lift heavy parts up high.',
  'A load farther from the crane’s center has more leverage to tip it.',
  2,
  plan([19, 17], [7, 9, 8, 5, 7]),
  angle(40, 'Set the boom 50° away from straight up.', '90° − 50° = 40°.'),
  drill(6, 5, 'A3 B2 D1 E3', true),
  joint(4, 6, 12),
  brace(3, 'down'),
  fit('Treads', 'Cab', 'Tower', 'Boom', 'Hook'),
);
build(
  'Garden shelter',
  'Give the readers a shady nook.',
  'Rafters span the space between beams and carry a roof.',
  6,
  plan([16, 14, 10], [8, 6, 7, 8, 7, 4]),
  measure(
    17.5,
    'rafter',
    1.5,
    'Add a 1.5 cm overhang to both ends of a 14.5 cm beam.',
    '14.5 + 1.5 + 1.5 = 17.5 cm.',
  ),
  angle(45),
  joint(6, 5, 12),
  brace(4),
  fit('Posts', 'Crosspieces', 'Rafters', 'Seat', 'Vines'),
  nail,
);
build(
  'Paddle steamer',
  'Take a trip upriver.',
  'Each paddle pushes water backward. The boat moves forward.',
  3,
  plan([17, 16, 12], [9, 6, 8, 5, 7, 10]),
  measure(16, 'keel', 3, 'Use two thirds of a 24 cm board.', '24 ÷ 3 × 2 = 16 cm.'),
  angle(30, 'Twelve paddles share a full turn.', '360° ÷ 12 = 30°.'),
  drill(7, 5, 'A1 C2 C4 E3', true),
  sand(3),
  fit('Keel', 'Deck', 'Cabin', 'Paddle', 'Funnels', 'Flag'),
);
build(
  'Play kitchen',
  'Serve warm soup at the lodge.',
  'A small space around a door lets it open without rubbing the frame.',
  1,
  measure(
    15.5,
    'door',
    2,
    'A 16.5 cm gap needs 0.5 cm free on each side.',
    '16.5 − 0.5 − 0.5 = 15.5 cm.',
  ),
  plan([17, 16, 13], [6, 9, 7, 9, 8, 7]),
  joint(2, 7, 12),
  drill(8, 4, 'A1 C3 B4 D2', true),
  sand(3),
  fit('Feet', 'Body', 'Window', 'Dials', 'Roof', 'Rails'),
  nail,
);
build(
  'Ferris wheel',
  'See the valley from above.',
  'Evenly spaced cars help the wheel turn smoothly.',
  0,
  plan([19, 17, 14], [9, 8, 6, 8, 10, 9]),
  angle(60, 'Space six cars evenly around a circle.', '360° ÷ 6 = 60°.'),
  measure(9.5, 'spoke', 4.5, 'The wheel is 19 cm across. Find its radius.', '19 ÷ 2 = 9.5 cm.'),
  drill(7, 5, 'A2 C1 E2', true),
  joint(7, 3, 12),
  brace(4, 'up'),
  fit('A frames', 'Axle', 'Wheel', 'Cars', 'Hub'),
);
build(
  'Dollhouse',
  'Help Clover move in.',
  'The stairs need the same rise at every step to feel even underfoot.',
  4,
  plan([20, 15, 15], [9, 7, 6, 8, 11, 9]),
  measure(3.5, 'step', 3, 'Six equal steps rise 21 cm in all.', '21 ÷ 6 = 3.5 cm.'),
  angle(35, 'The two equal roof angles add to 70°.', '70° ÷ 2 = 35°.'),
  joint(3, 6, 12),
  drill(8, 4, 'A2 B4 D1 C2', true),
  fit('Frame', 'Floors', 'Dividers', 'Windows', 'Stairs', 'Roof'),
  nail,
);
build(
  'Windmill',
  'Grind grain for the bakery.',
  'Blades of the same size balance the shaft as the wind pushes them around.',
  1,
  plan([18, 18, 17], [7, 11, 9, 8, 10, 8]),
  measure(12.5, 'blade', 4, 'Four blades share 50 cm of wood.', '50 ÷ 4 = 12.5 cm.'),
  angle(45, 'Place a blade halfway between up and right.', '90° ÷ 2 = 45°.'),
  joint(4, 5, 12),
  drill(7, 5, 'A2 B1 C4 D1 E2', true),
  brace(4, 'down'),
  fit('Tower', 'Windows', 'Cap', 'Shaft', 'Blades', 'Hub'),
);

// Allow for the width of one saw cut between neighboring pieces in each board.
build(
  'Carousel',
  'Give the fair a spinning ride.',
  'Place the horses the same distance from the center for an even ride.',
  0,
  plan([16, 16], [7, 9, 6, 8], 1),
  measure(10.5, 'pole', 5, 'Six poles share 63 cm.', '63 ÷ 6 = 10.5 cm.'),
  angle(60, 'Space six wooden horses around a circle.', '360° ÷ 6 = 60°.'),
  joint(5, 6, 14),
  drill(7, 5, 'A1 A3 C4 E1 E3', true),
  sand(3),
  fit('Base', 'Spindle', 'Poles', 'Horses', 'Canopy', 'Pennant'),
);
build(
  'Watermill',
  'Turn the stream into power.',
  'The river pushes the paddles, turning an axle inside the mill.',
  1,
  plan([19, 17], [7, 9, 9, 9], 1),
  measure(
    11.5,
    'paddle',
    6,
    'Leave 3 cm from 26 cm and split the rest in two.',
    '(26 − 3) ÷ 2 = 11.5 cm.',
  ),
  angle(30, 'Twelve paddles share a full circle.', '360° ÷ 12 = 30°.'),
  joint(7, 4, 14),
  brace(4, 'down'),
  drill(8, 5, 'A2 B1 C4 E3', true),
  fit('Walls', 'Doors', 'Roof', 'Axle', 'Water wheel', 'Hub'),
);
build(
  'Castle gate',
  'Welcome visitors to the castle.',
  'A drawbridge turns on a fixed line of hinges at one edge.',
  5,
  plan([19, 17], [8, 5, 6, 8, 6], 1),
  measure(
    14.5,
    'bridge',
    2,
    'The moat is 12 cm. Add 1.25 cm to both ends.',
    '12 + 1.25 + 1.25 = 14.5 cm.',
  ),
  angle(55, 'A raised bridge is 35° from vertical.', '90° − 35° = 55°.'),
  drill(9, 5, 'A1 A3 C5 E2 E4', true),
  brace(4, 'up'),
  joint(3, 8, 14),
  fit('Towers', 'Wall', 'Gate', 'Bars', 'Drawbridge', 'Banners'),
);
build(
  'Hilltop cabin',
  'Build a home above the snow.',
  'Raising a cabin on posts can keep the floor level on a slope.',
  3,
  plan([23, 17], [9, 6, 7, 9, 6], 1),
  measure(4.5, 'step', 7, 'A 36 cm climb has eight equal steps.', '36 ÷ 8 = 4.5 cm.'),
  angle(40, 'The top angle is 100°. Split what remains into two.', '(180° − 100°) ÷ 2 = 40°.'),
  joint(6, 6, 14),
  drill(8, 5, 'A2 B4 C2 D3 E1', true),
  brace(5),
  fit('Posts', 'Floor', 'Cabin', 'Porch', 'Door', 'Roof', 'Stairs'),
  nail,
);
build(
  'Mountain tram',
  'Connect the hill to the station.',
  'Two pairs of wheels share the load along a tram floor.',
  2,
  plan([20, 19, 14], [8, 7, 8, 6, 11, 10], 1),
  measure(18.5, 'floor', 3, 'Add 2.5 cm of space to four 4 cm seats.', '4 × 4 + 2.5 = 18.5 cm.'),
  joint(4, 7, 14),
  drill(9, 4, 'A1 A4 B2 C3 D5', true),
  angle(25, 'A slope rises 65° from vertical.', '90° − 65° = 25°.'),
  brace(4, 'down'),
  fit('Wheels', 'Platform', 'Posts', 'Roof', 'Rails', 'Benches', 'Bell', 'Steps'),
);
build(
  'Gear machine',
  'Make three gears turn together.',
  'Two touching gears turn in opposite directions. A third turns the same way as the first.',
  5,
  plan([18, 17, 16], [8, 7, 9, 8, 7, 9], 1),
  measure(
    7.5,
    'axle',
    8,
    'Keep 2.5 cm of a 25 cm rod. Split the rest into three.',
    '(25 − 2.5) ÷ 3 = 7.5 cm.',
  ),
  angle(15, 'Find half the space between 12 teeth on a circle.', '360° ÷ 12 ÷ 2 = 15°.'),
  joint(8, 5, 14),
  drill(9, 5, 'A1 B3 C5 D3 E1', true),
  fit('Base', 'Face', 'Axles', 'Drive gear', 'Center gear', 'Last gear', 'Crosspiece'),
  nail,
);
build(
  'Fire engine',
  'Reach the tallest branches.',
  'A ladder’s two side rails share the load on its rungs.',
  0,
  plan([22, 18, 16], [10, 7, 9, 6, 11, 10], 1),
  measure(17.5, 'rail', 4, 'Two equal rails and a 1 cm cut use 36 cm.', '(36 − 1) ÷ 2 = 17.5 cm.'),
  angle(20, 'Set the ladder 70° from vertical.', '90° − 70° = 20°.'),
  joint(5, 7, 14),
  drill(8, 5, 'A1 A3 C2 C4 E1 E3', true),
  brace(5, 'up'),
  sand(3),
  fit('Chassis', 'Back wheels', 'Front wheels', 'Cab', 'Pumps', 'Pivot', 'Ladder'),
);
build(
  'Covered bridge',
  'Carry the trail across the gorge.',
  'A row of triangles is called a truss. It carries weight out toward the supports.',
  0,
  plan([23, 20, 16], [9, 8, 6, 7, 10, 8, 7], 1),
  measure(
    13.5,
    'truss',
    6,
    'Four equal parts and three 1 cm cuts use 57 cm.',
    '(57 − 3) ÷ 4 = 13.5 cm.',
  ),
  angle(35, 'Two matching base angles share 70°.', '70° ÷ 2 = 35°.'),
  joint(4, 9, 14),
  drill(9, 5, 'A1 A3 C5 E2 E4', true),
  brace(5, 'down'),
  fit('Legs', 'Deck', 'Posts', 'Rails', 'Trusses', 'Gables', 'Roof', 'Ramps'),
  nail,
);
build(
  'Central station',
  'Get the station ready for the festival.',
  'A clock tower carries most of its weight straight down through its walls.',
  1,
  plan([25, 20, 18], [9, 8, 6, 9, 10, 9, 8], 1),
  measure(
    12.5,
    'clock hand',
    3.5,
    'The clock is 28 cm across. Stay 1.5 cm inside the edge.',
    '28 ÷ 2 − 1.5 = 12.5 cm.',
  ),
  angle(30, 'Four equal angles share 120°.', '120° ÷ 4 = 30°.'),
  joint(7, 6, 14),
  brace(5, 'up'),
  drill(9, 5, 'A2 A4 B1 C5 D1 E2 E4', true),
  sand(3),
  fit('Platform', 'Station', 'Roof', 'Clock tower', 'Clock', 'Door', 'Windows', 'Steps', 'Trees'),
);
build(
  'Grand treehouse',
  'Build a clubhouse for everyone!',
  'Every post, joint and brace does a job. Together they carry the cabin down to the roots.',
  0,
  plan([25, 22, 19], [7, 11, 5, 8, 9, 12, 6, 3], 1),
  measure(
    14.5,
    'beam',
    7.5,
    'A 64 cm plank needs 3 cuts of 1 cm. Keep 3 cm and make four equal beams.',
    '(64 − 3 − 3) ÷ 4 = 14.5 cm.',
  ),
  angle(
    45,
    'A right angle sits at the peak. Find one equal base angle.',
    '(180° − 90°) ÷ 2 = 45°.',
  ),
  joint(3, 9, 14),
  drill(9, 5, 'A1 A3 B4 C2 C5 D4 E1 E3', true),
  brace(5, 'down'),
  sand(3),
  fit('Roots', 'Tree', 'Leaves', 'Platform', 'Cabin', 'Door', 'Rails', 'Roof', 'Ladder', 'Flag'),
  nail,
);

export { levels };
export const level = (id) => levels[id - 1];
export const taskFor = (id, type) => level(id)?.steps.find((s) => s.type === type);
