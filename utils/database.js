const database = require('../config/database');

const connectDB = async () => {
  try {
    const connection = await database.getConnection();
    console.log('MySQL Database connected successfully');
    connection.release();
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exit(1);
  }
};

const query = async (sql, params = []) => {
  try {
    const [results] = await database.execute(sql, params);
    return results;
  } catch (error) {
    throw new Error(`Database query error: ${error.message}`);
  }
};

module.exports = {
  connectDB,
  query
};