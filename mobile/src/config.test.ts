import { getConfig } from "./config";

const API_URL = "EXPO_PUBLIC_API_URL";
const CLIENT_ID = "EXPO_PUBLIC_GOOGLE_CLIENT_ID";
const original = {
  [API_URL]: process.env[API_URL],
  [CLIENT_ID]: process.env[CLIENT_ID],
};

function setEnv(name: string, value: string | undefined): void {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

beforeEach(() => {
  setEnv(API_URL, "http://192.168.1.20:3000");
  setEnv(CLIENT_ID, "1234-abc.apps.googleusercontent.com");
});

afterEach(() => {
  setEnv(API_URL, original[API_URL]);
  setEnv(CLIENT_ID, original[CLIENT_ID]);
});

describe("getConfig", () => {
  it("gives the API's address and the web client id", () => {
    expect(getConfig()).toEqual({
      apiUrl: "http://192.168.1.20:3000",
      googleClientId: "1234-abc.apps.googleusercontent.com",
    });
  });

  it("drops a trailing slash from the API's address", () => {
    setEnv(API_URL, "https://jobs.example.com/");

    expect(getConfig().apiUrl).toBe("https://jobs.example.com");
  });

  // An unfilled copy of .env.example gives empty strings.
  it.each([undefined, ""])(
    "names EXPO_PUBLIC_API_URL alone when it is %p",
    (value) => {
      setEnv(API_URL, value);

      expect(getConfig).toThrow(API_URL);
      expect(getConfig).not.toThrow(CLIENT_ID);
    },
  );

  it.each([undefined, ""])(
    "names EXPO_PUBLIC_GOOGLE_CLIENT_ID alone when it is %p",
    (value) => {
      setEnv(CLIENT_ID, value);

      expect(getConfig).toThrow(CLIENT_ID);
      expect(getConfig).not.toThrow(API_URL);
    },
  );

  it("names both variables when both are missing", () => {
    setEnv(API_URL, undefined);
    setEnv(CLIENT_ID, undefined);

    expect(getConfig).toThrow(`${API_URL}, ${CLIENT_ID}`);
  });
});
