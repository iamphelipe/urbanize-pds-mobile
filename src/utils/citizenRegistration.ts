export function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}

export function optionalCpfToApi(value: string) {
  const digits = onlyDigits(value);

  if (value.trim() && digits.length !== 11) {
    throw new Error("Informe um CPF válido com 11 dígitos ou deixe o campo vazio.");
  }

  return digits || undefined;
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
