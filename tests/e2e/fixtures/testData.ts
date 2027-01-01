const RUN_ID = Date.now();

export interface TestMember {
  firstname: string;
  lastname:  string;
  email:     string;
  password:  string;
  phone:     string;
  address: {
    street:     string;
    unit?:      string;
    city:       string;
    state:      string;
    postalCode: string;
  };
}

export const buildTestMember = (testName: string): TestMember => ({
  firstname: 'Test',
  lastname:  testName,
  email:     `e2e_${testName}_${RUN_ID}@test.com`,
  password:  'TestPass1!',
  phone:     '5551212',
  address: {
    street:     '12 Main St.',
    city:       'Boston',
    state:      'MA',
    postalCode: '00001',
  },
});

export interface CreditCard {
  number:     string;
  expiration: string;
  csv:        string;
  postalCode: string;
  name:       string;
}

// Expiration format is MMYY (no slash) as confirmed by codegen. Computed so the
// test cards never expire: a fixed 1226 failed every card flow from 1 January 2027.
const testCardExpiration = `12${String(new Date().getFullYear() + 3).slice(-2)}`;
export const newVisa: CreditCard = {
  number:     '4111111111111111',
  expiration: testCardExpiration,
  csv:        '123',
  postalCode: '10036',
  name:       'Test Member',
};

export const newMastercard: CreditCard = {
  number:     '5555555555554444',
  expiration: testCardExpiration,
  csv:        '123',
  postalCode: '10036',
  name:       'Test Member',
};

export const basicMember   = { email: 'basic_member0@test.com',   password: 'password' };
export const adminMember   = { email: 'admin_member0@test.com',   password: 'password' };
export const paypalMember  = { email: 'paypal_member0@test.com',  password: 'password' };
// Reserved for active and backup expired-profile coverage. Renewal uses expired_member1.
export const expiredMember = { email: 'expired_member0@test.com', password: 'password' };
export const rmMember0     = { email: 'rm_member0@test.com',      password: 'password' };
export const rmMember1     = { email: 'rm_member1@test.com',      password: 'password' };
export const basicMember1  = { email: 'basic_member1@test.com',   password: 'password' };
