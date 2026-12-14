const emailLocalPartPattern = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const domainLabelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

const isValidEmailAddress = (value) => {
  if (typeof value !== 'string' || value.length > 150) return false;
  const parts = value.split('@');
  if (parts.length !== 2) return false;

  const [local, domain] = parts;
  if (!local || local.length > 64 || !emailLocalPartPattern.test(local)) return false;

  const labels = domain.toLowerCase().split('.');
  return labels.length >= 2 &&
    labels.every((label) => domainLabelPattern.test(label)) &&
    /^[a-z]{2,63}$/i.test(labels[labels.length - 1]);
};

module.exports = { isValidEmailAddress };
