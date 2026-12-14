const BRANCHES = Object.freeze([
  'CSE',
  'Data science',
  'AIML',
  'Robotics',
  'ISE',
  'ECE',
  'ETE',
  'EEE',
  'Mechanical',
  'Civil'
]);

module.exports = { BRANCHES, branchSet: new Set(BRANCHES) };
