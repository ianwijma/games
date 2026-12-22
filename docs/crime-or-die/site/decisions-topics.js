/* Topic tags (added on this site, not in the source) and which rows change which.
   RELATIONS: [newer row, kind, older row, note]
   kind: refines = adds to it; replaces = the older row no longer holds (whole);
         part = the older row no longer holds in one part; fills = answers an open point;
         quiet = the newer row changes the older one but does not name it (review finding 23). */
window.DECISION_TOPICS = {
  "Basics and scope": [1,2,3,4,5,10,16,17,26,27,84,85,96,102,125,135,143],
  "Earning and cash": [6,14,18,20,30,31,32,41,50,51,61,62,63,80,81,97,110,117,118,120,123,126,129,133],
  "Quota and run": [15,33,40,53,82,101,113,115,128],
  "Police and heat": [22,42,49,57,58,59,60,92,98,100,116,121,122],
  "Co-op and lobby": [19,23,34,43,48,52,55,56,93,99,106,107,108,112,119,127,132],
  "Gear and shop": [7,24,25,54,64,65,66,67,68,69,70,71,83,103,104,109,124,130,131],
  "Map and world": [8,9,28,36,37,38,44,45,46,47,86,87,88,89,90,91,111,114,134,136,137,138,149],
  "Look, screens, controls": [11,12,13,21,29,35,39,72,73,74,75,76,77,78,79,94,95,105,139,140,141,142,144,145,146,147,148,150,151]
};
window.DECISION_RELATIONS = [
  [29, "fills", 11],
  [35, "fills", 28],
  [104, "replaces", 70],
  [106, "refines", 52],
  [97, "refines", 31], [97, "refines", 32],
  [99, "refines", 48],
  [100, "refines", 49],
  [103, "refines", 64],
  [105, "refines", 13],
  [107, "refines", 84],
  [108, "refines", 93],
  [115, "refines", 33], [115, "refines", 52], [115, "refines", 53],
  [116, "refines", 31],
  [118, "part", 109],
  [119, "refines", 93], [119, "refines", 108],
  [120, "refines", 32], [120, "refines", 97],
  [121, "part", 84],
  [122, "refines", 22],
  [123, "refines", 80],
  [124, "refines", 71],
  [127, "refines", 23],
  [128, "refines", 113],
  [129, "part", 110],
  [130, "refines", 90], [130, "refines", 104],
  [131, "refines", 71], [131, "refines", 84],
  [133, "refines", 62],
  [134, "refines", 88],
  [138, "part", 45], [138, "part", 87],
  [139, "refines", 72], [139, "refines", 73], [139, "refines", 74],
  [140, "refines", 13], [140, "refines", 105],
  [141, "refines", 105], [141, "refines", 140],
  [142, "replaces", 140], [142, "replaces", 141],
  [145, "part", 142],
  [146, "refines", 67],
  [147, "settles", 146],
  [148, "settles", 145],
  [150, "part", 146], [150, "refines", 148],
  [94, "fills", 76],
  [31, "quiet", 18], [114, "quiet", 18],
  [86, "quiet", 8], [86, "quiet", 24], [86, "quiet", 74],
  [113, "quiet", 16]
];
