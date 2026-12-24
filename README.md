# Pretty Mermaid

Pretty Mermaid 🧜‍♀️ - Make your Mermaid diagrams actually pretty. Enhances Obsidian's default Mermaid rendering with better styling, colors, and smooth appearance. Because life's too short for ugly flowcharts.

![Pretty Mermaid Plugin](https://img.shields.io/badge/version-1.1.0-blue.svg) ![Obsidian Plugin](https://img.shields.io/badge/Obsidian-Plugin-purple.svg) ![MIT License](https://img.shields.io/badge/license-MIT-green.svg)

## 🌟 Features

- **🎨 Two Beautiful Themes**: 
  - **Classic**: Official Mermaid colors with lavender and yellow nodes
  - **Monochrome**: Clean monochrome styling for business presentations
- **📱 Responsive Design**: Makes Mermaid diagrams fully responsive (unlike the default static sizing)
- **✨ Enhanced Styling**: Improved typography with authentic Trebuchet MS font
- **🔧 Smart Sizing**: Fixes common cropping and sizing issues with Mermaid diagrams  
- **🚀 Instant Application**: Works automatically on all existing Mermaid diagrams
- **⚙️ Simple Settings**: Easy theme switching with immediate preview
- **🎯 Zero Configuration**: Works perfectly out of the box

## 📸 Screenshots

*See `docs/03-showcase.md` for complete examples with both themes!*

## 🚀 Installation

### With BRAT (Recommended, desktop and mobile)
1. Install and enable the [BRAT](https://github.com/TfTHacker/obsidian42-brat) community plugin
2. Open Settings > BRAT > Add beta plugin
3. Paste `https://github.com/cuongtransc/ct-obsidian-pretty-mermaid` and pick the latest version
4. Enable "CT Pretty Mermaid" in Settings > Community plugins

### Manual Installation
1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/cuongtransc/ct-obsidian-pretty-mermaid/releases/latest)
2. Copy them to your vault's `.obsidian/plugins/ct-pretty-mermaid/` folder
3. Enable the plugin in Obsidian's Community Plugins settings

## 🎯 Usage

1. **Install & Enable**: The plugin works immediately after installation
2. **Choose Your Theme**: Go to Settings → Pretty Mermaid and select:
   - **Classic**: Official Mermaid styling with beautiful colors
   - **Monochrome**: Clean monochrome for business use
3. **Enjoy Beautiful Diagrams**: All your Mermaid diagrams are instantly enhanced!

### Example

Before Pretty Mermaid:
- Basic gray boxes with default fonts
- Poor contrast and readability
- Inconsistent styling
- **Static sizing that doesn't adapt to different screen sizes**

After Pretty Mermaid:
- Beautiful color schemes with proper contrast
- Professional typography with Trebuchet MS
- Consistent, polished appearance
- **Fully responsive diagrams that scale perfectly on any device**

## 🎨 Themes

### Classic Theme
- **Colors**: Official Mermaid lavender (#ECECFF) and yellow (#ffffde) nodes
- **Borders**: Elegant orchid (#9370DB) and olive (#aaaa33) accents
- **Style**: Authentic Mermaid appearance with enhanced readability

### Monochrome Theme  
- **Colors**: Clean monochrome with white and gray tones
- **Style**: Perfect for business presentations and professional documentation
- **Focus**: Maximum readability and minimal distraction

## ⚠️ Plugin id change

The plugin id changed from `pretty-mermaid` to `ct-pretty-mermaid`. After updating, re-enable the plugin once per vault (Settings > Community plugins).

## 🛠️ Development

This plugin is built with modern TypeScript and follows Obsidian best practices.

### Quick Start
```bash
# Clone and setup
git clone https://github.com/cuongtransc/ct-obsidian-pretty-mermaid.git
cd ct-obsidian-pretty-mermaid
npm install

# Development with hot reload
npm run dev

# Build for production  
npm run build
```

### Testing
We use Playwright for automated visual regression testing:

```bash
# Install test dependencies
npm install -D @playwright/test
npx playwright install

# Run tests
npm run test:all
```

### Releasing
```bash
npm version 1.2.0 --no-git-tag-version   # bumps package.json, manifest.json, versions.json
git commit -am "chore: release 1.2.0" && git tag 1.2.0 && git push origin main 1.2.0
```
The `Release` workflow builds the tag and attaches `main.js`, `manifest.json` and `styles.css`, which is what BRAT installs. The tag must equal the version in `manifest.json` (no `v` prefix).

## 🤝 Contributing

We welcome contributions! Please see our development roadmap in `docs/02-development-plan.md`.

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes and add tests
4. Commit your changes (`git commit -m 'Add amazing feature'`)
5. Push to the branch (`git push origin feature/amazing-feature`)
6. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Built for the amazing [Obsidian](https://obsidian.md) community
- Uses official [Mermaid.js](https://mermaid.js.org) color schemes
- Fork of [Pretty Mermaid](https://github.com/calvinku/pretty-mermaid), created by [Calvin Ku](https://github.com/calvinku) & [Claude](https://claude.ai)

## 📞 Support

- **Issues**: [GitHub Issues](https://github.com/cuongtransc/ct-obsidian-pretty-mermaid/issues)

---

*Transform your Mermaid diagrams from functional to fantastic! ✨*