const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();
const cookieParser = require('cookie-parser');


const authRoutes = require('./routes/auth');
const merchantRoutes = require('./routes/merchants');
const categoryRoutes = require('./routes/categories');
const userRoutes = require('./routes/users');
const productRoutes = require('./routes/products');
const postRoutes = require('./routes/posts');
const affiliateRoutes = require('./routes/affiliate');
const { connectDB } = require('./utils/database');

const app = express();


app.use(helmet());
app.use(cors());
app.use(cookieParser());


// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);


app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));


connectDB();


app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/merchants', merchantRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/posts', postRoutes);
app.use('/api/v1/affiliate', affiliateRoutes);


// app.get('/api/health', (req, res) => {
//   res.status(200).json({ 
//     status: 'OK', 
//     message: 'Affiliate website API is running',
//     timestamp: new Date().toISOString()
//   });
// });


// app.use(errorHandler);


app.use((req, res) => {
  res.status(404).send("Not Found");
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});