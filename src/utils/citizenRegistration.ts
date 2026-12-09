export function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

function cpfCheckDigit(digits: string) {
  const sum = Array.from(digits).reduce(
    (total, digit, index) => total + Number(digit) * (digits.length + 1 - index),
    0,
  );
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

export function cpfToApi(value: string) {
  if (!value.trim()) {
    throw new Error("Informe seu CPF.");
  }

  const digits = onlyDigits(value);
  if (!/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(value.trim())) {
    throw new Error("Informe um CPF válido com 11 dígitos.");
  }

  const base = digits.slice(0, 9);
  const firstDigit = cpfCheckDigit(base);
  const secondDigit = cpfCheckDigit(base + firstDigit);
  if (/^(\d)\1{10}$/.test(digits) || digits.slice(9) !== `${firstDigit}${secondDigit}`) {
    throw new Error("Informe um CPF válido.");
  }

  return digits;
}

export function formatCpf(value: string) {
  const digits = onlyDigits(value).slice(
    0,
    11,
  );

  return digits
    .replace(/^(\d{3})(\d)/, "$1.$2")
    .replace(
      /^(\d{3})\.(\d{3})(\d)/,
      "$1.$2.$3",
    )
    .replace(
      /^(\d{3})\.(\d{3})\.(\d{3})(\d)/,
      "$1.$2.$3-$4",
    );
}

export function formatPhone(value: string) {
  const digits = onlyDigits(value).slice(
    0,
    11,
  );

  if (digits.length <= 10) {
    return digits
      .replace(/^(\d{2})(\d)/, "($1) $2")
      .replace(/(\d{4})(\d)/, "$1-$2");
  }

  return digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d)/, "$1-$2");
}

export function formatBirthDate(
  value: string,
) {
  const digits = onlyDigits(value).slice(
    0,
    8,
  );

  return digits
    .replace(/^(\d{2})(\d)/, "$1/$2")
    .replace(
      /^(\d{2})\/(\d{2})(\d)/,
      "$1/$2/$3",
    );
}

export function birthDateToApi(
  value: string,
) {
  if (!value.trim()) {
    throw new Error(
      "Informe sua data de nascimento.",
    );
  }

  const digits = onlyDigits(value);

  if (digits.length !== 8) {
    throw new Error(
      "Informe a data de nascimento no formato DD/MM/AAAA.",
    );
  }

  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);

  const date = new Date(
    Number(year),
    Number(month) - 1,
    Number(day),
  );

  const isValidDate =
    date.getFullYear() === Number(year) &&
    date.getMonth() + 1 === Number(month) &&
    date.getDate() === Number(day);

  if (!isValidDate) {
    throw new Error(
      "Data de nascimento inválida.",
    );
  }

  return `${year}-${month}-${day}`;
}

export function isAtLeast18YearsOld(
  value: string,
) {
  const [year, month, day] = value
    .split("-")
    .map(Number);

  const today = new Date();

  let age =
    today.getFullYear() - year;

  const hasNotHadBirthdayThisYear =
    today.getMonth() + 1 < month ||
    (today.getMonth() + 1 === month &&
      today.getDate() < day);

  if (hasNotHadBirthdayThisYear) {
    age -= 1;
  }

  return age >= 18;
}
