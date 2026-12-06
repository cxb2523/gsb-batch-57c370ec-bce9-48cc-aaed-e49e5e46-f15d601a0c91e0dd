export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const temperature = [-7, -5, 0, 6, 12, 16, 19, 17, 12, 6, 0, -5];
const rain = [78, 61, 55, 48, 52, 44, 38, 47, 63, 85, 92, 88];

export const weather = months.map((month, at) => ({
  month,
  at,
  temperature: temperature[at]!,
  rain: rain[at]!,
}));
