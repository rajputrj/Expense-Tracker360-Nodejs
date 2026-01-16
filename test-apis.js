const http = require('http');

const API_BASE = 'http://localhost:3000/api';
let authToken = '';

// Helper function to make HTTP requests
function makeRequest(method, path, data = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, API_BASE);
    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (token) {
      options.headers['Authorization'] = `Bearer ${token}`;
    }

    const req = http.request(url, options, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = body ? JSON.parse(body) : {};
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

async function testAPIs() {
  console.log('🧪 Testing Expense Tracker APIs...\n');

  // Test 1: Health Check
  console.log('1. Testing Health Check...');
  try {
    const health = await makeRequest('GET', '/health');
    if (health.status === 200) {
      console.log('   ✅ Health check passed\n');
    } else {
      console.log('   ❌ Health check failed\n');
    }
  } catch (e) {
    console.log('   ❌ Health check error:', e.message, '\n');
  }

  // Test 2: Login
  console.log('2. Testing Login API...');
  try {
    const login = await makeRequest('POST', '/auth/login', {
      username: 'superadmin',
      password: 'superadmin123',
    });
    if (login.status === 200 && login.data.token) {
      authToken = login.data.token;
      console.log('   ✅ Login successful');
      console.log(`   User: ${login.data.user.name} (${login.data.user.role})\n`);
    } else {
      console.log('   ❌ Login failed:', login.data.message || 'Unknown error', '\n');
      return;
    }
  } catch (e) {
    console.log('   ❌ Login error:', e.message, '\n');
    return;
  }

  // Test 3: Get Current User
  console.log('3. Testing Get Current User API...');
  try {
    const me = await makeRequest('GET', '/auth/me', null, authToken);
    if (me.status === 200) {
      console.log('   ✅ Get current user successful\n');
    } else {
      console.log('   ❌ Get current user failed\n');
    }
  } catch (e) {
    console.log('   ❌ Get current user error:', e.message, '\n');
  }

  // Test 4: Get Users
  console.log('4. Testing Get Users API...');
  try {
    const users = await makeRequest('GET', '/users', null, authToken);
    if (users.status === 200) {
      console.log(`   ✅ Get users successful (${Array.isArray(users.data) ? users.data.length : 0} users)\n`);
    } else {
      console.log('   ❌ Get users failed:', users.data.message || 'Unknown error', '\n');
    }
  } catch (e) {
    console.log('   ❌ Get users error:', e.message, '\n');
  }

  // Test 5: Get Tours
  console.log('5. Testing Get Tours API...');
  try {
    const tours = await makeRequest('GET', '/tours', null, authToken);
    if (tours.status === 200) {
      console.log(`   ✅ Get tours successful (${Array.isArray(tours.data) ? tours.data.length : 0} tours)\n`);
    } else {
      console.log('   ❌ Get tours failed:', tours.data.message || 'Unknown error', '\n');
    }
  } catch (e) {
    console.log('   ❌ Get tours error:', e.message, '\n');
  }

  // Test 6: Get Expenses
  console.log('6. Testing Get Expenses API...');
  try {
    const expenses = await makeRequest('GET', '/expenses', null, authToken);
    if (expenses.status === 200) {
      console.log(`   ✅ Get expenses successful (${Array.isArray(expenses.data) ? expenses.data.length : 0} expenses)\n`);
    } else {
      console.log('   ❌ Get expenses failed:', expenses.data.message || 'Unknown error', '\n');
    }
  } catch (e) {
    console.log('   ❌ Get expenses error:', e.message, '\n');
  }

  // Test 7: Get Settlements
  console.log('7. Testing Get Settlements API...');
  try {
    const settlements = await makeRequest('GET', '/settlements', null, authToken);
    if (settlements.status === 200) {
      console.log(`   ✅ Get settlements successful (${Array.isArray(settlements.data) ? settlements.data.length : 0} settlements)\n`);
    } else {
      console.log('   ❌ Get settlements failed:', settlements.data.message || 'Unknown error', '\n');
    }
  } catch (e) {
    console.log('   ❌ Get settlements error:', e.message, '\n');
  }

  // Test 8: Get My Balances
  console.log('8. Testing Get My Balances API...');
  try {
    const balances = await makeRequest('GET', '/settlements/my-balances', null, authToken);
    if (balances.status === 200) {
      console.log('   ✅ Get my balances successful\n');
    } else {
      console.log('   ❌ Get my balances failed:', balances.data.message || 'Unknown error', '\n');
    }
  } catch (e) {
    console.log('   ❌ Get my balances error:', e.message, '\n');
  }

  console.log('✅ API Testing Complete!\n');
}

testAPIs().catch(console.error);
