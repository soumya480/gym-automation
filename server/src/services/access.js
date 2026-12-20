const User = require('../models/User');

// IDs of the members assigned to a trainer
const assignedMemberIds = (trainerId) => User.find({ role: 'member', trainer: trainerId }).distinct('_id');

// Can `user` see / manage data that belongs to member `memberId`?
async function canAccessMember(user, memberId) {
  if (user.role === 'admin') return true;
  if (user.role === 'member') return String(user._id) === String(memberId);
  if (user.role === 'trainer') return !!(await User.exists({ _id: memberId, role: 'member', trainer: user._id }));
  return false;
}

module.exports = { assignedMemberIds, canAccessMember };
