import React from 'react'
import { render, screen } from '@testing-library/react'
import Home from '../app/page'
import '@testing-library/jest-dom'

describe('Dashboard Home Page', () => {
  it('renders monorepo scaffold heading', () => {
    render(<Home />)
    expect(screen.getByText(/AutoLand AI Monorepo Scaffold/i)).toBeInTheDocument()
  })
})
