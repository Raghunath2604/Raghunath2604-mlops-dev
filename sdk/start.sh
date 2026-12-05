#!/bin/bash
# Start mlopsde.me local API server
pip install flask flask-cors requests -q
echo ''
echo 'Starting mlopsde.me API server...'
python server/api.py
