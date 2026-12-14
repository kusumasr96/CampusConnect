export function isValidEmailAddress(value) {
  if (typeof value !== 'string' || value.length > 150) return false;
  const parts = value.split('@');
  if (parts.length !== 2) return false;
  const [local, domain] = parts;
  if (
    !local ||
    local.length > 64 ||
    !/^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local)
  ) return false;

  const labels = domain.toLowerCase().split('.');
  if (
    labels.length < 2 ||
    labels.some((label) => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)) ||
    !/^[a-z]{2,63}$/i.test(labels[labels.length - 1])
  ) return false;

  return true;
}
